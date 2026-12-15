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

public record ListCollaboratorsQuery(Actor Actor, Guid DocumentId) : IRequest<CollaboratorListResult>;
public record AddCollaboratorCommand(Actor Actor, Guid DocumentId, string? Email, string? Role) : IRequest<CollaboratorDto>;
public record UpdateCollaboratorCommand(Actor Actor, Guid DocumentId, Guid CollaboratorId, string? Role) : IRequest<CollaboratorDto>;
public record RemoveCollaboratorCommand(Actor Actor, Guid DocumentId, Guid CollaboratorId) : IRequest;

internal static class CollaboratorMapping
{
    public static CollaboratorDto ToDto(DocumentCollaborator c, string? fallbackName = null) =>
        new(c.Id, c.DocumentId, c.UserId, c.UserEmail, c.Name ?? fallbackName,
            DocumentRoles.Effective(c.Permission).ToRoleName(), c.GrantedAt);

    public static Permission ParseRole(string? role) =>
        PermissionExtensions.TryParseRole(role, out var p)
            ? p
            : throw new ValidationException("O papel deve ser \"editor\" ou \"viewer\".", "PAPEL_INVALIDO");
}

internal static class DocumentRoles
{
    public static Permission Effective(Permission stored) => Document.EffectiveRole(stored);
}

public class ListCollaboratorsHandler(
    DocumentAccessService access, IUserRepository users) : IRequestHandler<ListCollaboratorsQuery, CollaboratorListResult>
{
    public async Task<CollaboratorListResult> Handle(ListCollaboratorsQuery request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.View, ct);

        // Quem só lê por o documento ser público não enxerga e-mails de terceiros.
        if (loaded.Access.ViaPublicOnly) return new CollaboratorListResult([], 0);

        var ids = loaded.Collaborators.Where(c => !string.IsNullOrEmpty(c.UserId)).Select(c => c.UserId!);
        var known = await users.GetByIdsAsync(ids, ct);
        var list = loaded.Collaborators
            .OrderBy(c => c.GrantedAt)
            .Select(c => CollaboratorMapping.ToDto(c, c.UserId is not null && known.TryGetValue(c.UserId, out var u) ? u.Name : null))
            .ToList();
        return new CollaboratorListResult(list, list.Count);
    }
}

public class AddCollaboratorHandler(
    DocumentAccessService access,
    ICollaboratorRepository collaborators,
    IUserRepository users,
    IUnitOfWork unitOfWork,
    IAuditService audit) : IRequestHandler<AddCollaboratorCommand, CollaboratorDto>
{
    private const int MaxCollaborators = 100;

    public async Task<CollaboratorDto> Handle(AddCollaboratorCommand request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Manage, ct);
        var permission = CollaboratorMapping.ParseRole(request.Role);

        var email = Emails.Normalize(request.Email);
        if (!Emails.IsValid(email))
            throw new ValidationException("Informe um e-mail válido.", "EMAIL_INVALIDO");

        var owner = await users.GetByIdAsync(loaded.Document.OwnerId, ct);
        if (email == Emails.Normalize(request.Actor.Email) || (owner is not null && Emails.Normalize(owner.Email) == email))
            throw new ValidationException("O dono do documento já tem acesso total.", "DONO_JA_TEM_ACESSO");

        // Se a pessoa já fez login, liga direto ao UserId; senão o vínculo acontece no primeiro acesso.
        var existingUser = await users.GetByEmailAsync(email, ct);
        var existing = loaded.Collaborators.FirstOrDefault(c => Emails.Normalize(c.UserEmail) == email);

        if (existing is null)
        {
            if (loaded.Collaborators.Count >= MaxCollaborators)
                throw new ConflictException("O documento atingiu o limite de colaboradores.", "LIMITE_COLABORADORES");

            existing = new DocumentCollaborator
            {
                DocumentId = loaded.Document.Id,
                UserEmail = email,
                UserId = existingUser?.Id,
                Name = existingUser?.Name,
                Permission = permission,
                GrantedAt = DateTime.UtcNow
            };
            collaborators.Add(existing);
        }
        else
        {
            existing.Permission = permission;
            if (existing.UserId is null && existingUser is not null)
            {
                existing.UserId = existingUser.Id;
                existing.Name ??= existingUser.Name;
            }
        }

        await unitOfWork.SaveChangesAsync(ct);
        await audit.LogAsync(loaded.Document.Id, request.Actor.Id, "collaborator_added", new { email, role = request.Role });
        await access.InvalidateListsAsync(loaded.Document.OwnerId, request.Actor.Id, [existing], ct);
        return CollaboratorMapping.ToDto(existing);
    }
}

public class UpdateCollaboratorHandler(
    DocumentAccessService access,
    ICollaboratorRepository collaborators,
    IUnitOfWork unitOfWork,
    IAuditService audit) : IRequestHandler<UpdateCollaboratorCommand, CollaboratorDto>
{
    public async Task<CollaboratorDto> Handle(UpdateCollaboratorCommand request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Manage, ct);
        var permission = CollaboratorMapping.ParseRole(request.Role);
        var row = await collaborators.GetByIdAsync(request.DocumentId, request.CollaboratorId, ct)
                  ?? throw new NotFoundException("Colaborador não encontrado.");

        row.Permission = permission;
        await unitOfWork.SaveChangesAsync(ct);
        await audit.LogAsync(loaded.Document.Id, request.Actor.Id, "collaborator_role_changed", new { row.UserEmail, role = request.Role });
        await access.InvalidateListsAsync(loaded.Document.OwnerId, request.Actor.Id, [row], ct);
        return CollaboratorMapping.ToDto(row);
    }
}

public class RemoveCollaboratorHandler(
    DocumentAccessService access,
    ICollaboratorRepository collaborators,
    IUnitOfWork unitOfWork,
    IAuditService audit) : IRequestHandler<RemoveCollaboratorCommand>
{
    public async Task Handle(RemoveCollaboratorCommand request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Manage, ct);
        var row = await collaborators.GetByIdAsync(request.DocumentId, request.CollaboratorId, ct)
                  ?? throw new NotFoundException("Colaborador não encontrado.");

        collaborators.Remove(row);
        await unitOfWork.SaveChangesAsync(ct);
        await audit.LogAsync(loaded.Document.Id, request.Actor.Id, "collaborator_removed", new { row.UserEmail });
        await access.InvalidateListsAsync(loaded.Document.OwnerId, request.Actor.Id, [row], ct);
    }
}
