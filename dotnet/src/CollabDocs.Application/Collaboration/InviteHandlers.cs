using CollabDocs.Application.Content;
using CollabDocs.Application.Documents;
using CollabDocs.Application.DTOs;
using CollabDocs.Application.Interfaces;
using CollabDocs.Domain;
using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using CollabDocs.Domain.Exceptions;
using CollabDocs.Domain.Interfaces;
using MediatR;

namespace CollabDocs.Application.Collaboration;

public record CreateInviteCommand(Actor Actor, Guid DocumentId, string? Role, int? ExpiresInHours) : IRequest<InviteCreatedDto>;
public record ListInvitesQuery(Actor Actor, Guid DocumentId) : IRequest<IReadOnlyList<InviteListItemDto>>;
public record RevokeInviteCommand(Actor Actor, Guid DocumentId, Guid InviteId) : IRequest;
public record PreviewInviteQuery(Actor Actor, string Token) : IRequest<InvitePreviewDto>;
public record AcceptInviteCommand(Actor Actor, string Token) : IRequest<InviteAcceptedDto>;

public class CreateInviteHandler(
    DocumentAccessService access, IInviteRepository invites, IUnitOfWork unitOfWork, IAuditService audit)
    : IRequestHandler<CreateInviteCommand, InviteCreatedDto>
{
    public const int DefaultHours = 72;
    private const int MaxActiveInvites = 20;

    public async Task<InviteCreatedDto> Handle(CreateInviteCommand request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Manage, ct);
        var role = CollaboratorMapping.ParseRole(request.Role);

        var hours = request.ExpiresInHours ?? DefaultHours;
        if (hours is < 1 or > 168)
            throw new ValidationException("A validade deve ficar entre 1 e 168 horas.", "VALIDADE_INVALIDA");

        var now = DateTime.UtcNow;
        if ((await invites.ListActiveAsync(request.DocumentId, now, ct)).Count >= MaxActiveInvites)
            throw new ConflictException("Há convites ativos demais. Revogue algum antes de criar outro.", "LIMITE_CONVITES");

        var token = TokenHasher.NewToken();
        var invite = new DocumentInvite
        {
            DocumentId = loaded.Document.Id,
            TokenHash = TokenHasher.Hash(token),
            Role = role,
            CreatedBy = request.Actor.Id,
            CreatedAt = now,
            ExpiresAt = now.AddHours(hours)
        };
        invites.Add(invite);
        await unitOfWork.SaveChangesAsync(ct);

        // O token puro nunca entra no log; só o id do convite.
        await audit.LogAsync(loaded.Document.Id, request.Actor.Id, "invite_created", new { inviteId = invite.Id, role = request.Role });
        return new InviteCreatedDto(invite.Id, token, role.ToRoleName(), invite.ExpiresAt);
    }
}

public class ListInvitesHandler(DocumentAccessService access, IInviteRepository invites)
    : IRequestHandler<ListInvitesQuery, IReadOnlyList<InviteListItemDto>>
{
    public async Task<IReadOnlyList<InviteListItemDto>> Handle(ListInvitesQuery request, CancellationToken ct)
    {
        await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Manage, ct);
        var list = await invites.ListActiveAsync(request.DocumentId, DateTime.UtcNow, ct);
        return list.Select(i => new InviteListItemDto(i.Id, i.Role.ToRoleName(), i.ExpiresAt, i.CreatedAt, i.Uses)).ToList();
    }
}

public class RevokeInviteHandler(
    DocumentAccessService access, IInviteRepository invites, IUnitOfWork unitOfWork, IAuditService audit)
    : IRequestHandler<RevokeInviteCommand>
{
    public async Task Handle(RevokeInviteCommand request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Manage, ct);
        var invite = await invites.GetByIdAsync(request.DocumentId, request.InviteId, ct)
                     ?? throw new NotFoundException("Convite não encontrado.");
        invite.RevokedAt ??= DateTime.UtcNow;
        await unitOfWork.SaveChangesAsync(ct);
        await audit.LogAsync(loaded.Document.Id, request.Actor.Id, "invite_revoked", new { inviteId = invite.Id });
    }
}

internal static class InviteLookup
{
    /// <summary>Convite inexistente, expirado ou revogado: tudo vira o mesmo 404, para não ajudar quem adivinha tokens.</summary>
    public static async Task<(DocumentInvite Invite, Document Document)> FindActiveAsync(
        string token, IInviteRepository invites, IDocumentRepository documents, CancellationToken ct)
    {
        var notFound = new NotFoundException("Convite inválido ou expirado.", "CONVITE_INVALIDO");
        if (string.IsNullOrWhiteSpace(token) || token.Length > 200) throw notFound;

        var invite = await invites.GetByTokenHashAsync(TokenHasher.Hash(token), ct);
        if (invite is null || !invite.IsActive(DateTime.UtcNow)) throw notFound;

        var document = await documents.GetByIdAsync(invite.DocumentId, ct) ?? throw notFound;
        return (invite, document);
    }
}

public class PreviewInviteHandler(IInviteRepository invites, IDocumentRepository documents, IUserRepository users)
    : IRequestHandler<PreviewInviteQuery, InvitePreviewDto>
{
    public async Task<InvitePreviewDto> Handle(PreviewInviteQuery request, CancellationToken ct)
    {
        var (invite, document) = await InviteLookup.FindActiveAsync(request.Token, invites, documents, ct);
        var owner = await users.GetByIdAsync(document.OwnerId, ct);
        return new InvitePreviewDto(document.Id, document.Title, invite.Role.ToRoleName(), owner?.Name, invite.ExpiresAt);
    }
}

public class AcceptInviteHandler(
    IInviteRepository invites,
    IDocumentRepository documents,
    ICollaboratorRepository collaborators,
    IUnitOfWork unitOfWork,
    IDocumentCacheService cache,
    IAuditService audit) : IRequestHandler<AcceptInviteCommand, InviteAcceptedDto>
{
    public async Task<InviteAcceptedDto> Handle(AcceptInviteCommand request, CancellationToken ct)
    {
        var (invite, document) = await InviteLookup.FindActiveAsync(request.Token, invites, documents, ct);
        var actor = request.Actor;

        if (document.OwnerId == actor.Id)
            return new InviteAcceptedDto(document.Id, Permission.Owner.ToRoleName());

        var invited = Document.EffectiveRole(invite.Role);
        var row = await collaborators.FindAsync(document.Id, actor.Id, actor.Email, ct);

        if (row is null)
        {
            row = new DocumentCollaborator
            {
                DocumentId = document.Id,
                UserId = actor.Id,
                UserEmail = actor.Email,
                Name = actor.Name,
                Permission = invited,
                GrantedAt = DateTime.UtcNow
            };
            collaborators.Add(row);
        }
        else
        {
            // Nunca rebaixa: quem já era editor continua editor ao aceitar um convite de leitor.
            if (invited > Document.EffectiveRole(row.Permission)) row.Permission = invited;
            row.UserId ??= actor.Id;
            row.Name ??= actor.Name;
        }

        invite.Uses++;
        await unitOfWork.SaveChangesAsync(ct);
        await audit.LogAsync(document.Id, actor.Id, "invite_accepted", new { inviteId = invite.Id });
        await cache.InvalidateUserAsync(actor.Id, ct);

        return new InviteAcceptedDto(document.Id, Document.EffectiveRole(row.Permission).ToRoleName());
    }
}
