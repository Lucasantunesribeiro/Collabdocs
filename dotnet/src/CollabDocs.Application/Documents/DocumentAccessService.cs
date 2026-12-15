using CollabDocs.Application.DTOs;
using CollabDocs.Application.Interfaces;
using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using CollabDocs.Domain.Exceptions;
using CollabDocs.Domain.Interfaces;

namespace CollabDocs.Application.Documents;

public sealed record LoadedDocument(
    Document Document, DocumentAccess Access, IReadOnlyList<DocumentCollaborator> Collaborators);

/// <summary>
/// Ponto único que carrega o documento e aplica a matriz de papéis.
/// Sem acesso a documento privado vira 404; com acesso mas sem a ação vira 403.
/// </summary>
public class DocumentAccessService(
    IDocumentRepository documents,
    ICollaboratorRepository collaborators,
    IUserRepository users,
    IDocumentCacheService cache)
{
    public async Task<LoadedDocument> RequireAsync(
        Guid documentId, Actor actor, DocumentAction action, CancellationToken ct)
    {
        var document = await documents.GetByIdAsync(documentId, ct) ?? throw new NotFoundException("Documento não encontrado.");
        var list = await collaborators.GetByDocumentIdAsync(documentId, ct);
        var access = document.GetAccess(actor.Id, actor.Email, list);

        if (!access.HasAccess) throw new NotFoundException("Documento não encontrado.");
        if (!access.Allows(action)) throw new ForbiddenException(DeniedMessage(action));
        return new LoadedDocument(document, access, list);
    }

    public async Task<DocumentDto> ToDtoAsync(LoadedDocument loaded, CancellationToken ct)
    {
        var d = loaded.Document;
        var owner = await users.GetByIdAsync(d.OwnerId, ct);
        return new DocumentDto(
            d.Id, d.Title, d.Visibility.ToString().ToLowerInvariant(),
            loaded.Access.Role!.Value.ToRoleName(), d.OwnerId, owner?.Name, d.Version,
            d.CreatedAt, d.UpdatedAt, loaded.Collaborators.Count, d.Content,
            d.YjsState is null ? null : Convert.ToBase64String(d.YjsState));
    }

    /// <summary>Invalida a lista em cache do dono, do autor e de todo colaborador já ligado a uma conta.</summary>
    public async Task InvalidateListsAsync(
        string ownerId, string actorId, IEnumerable<DocumentCollaborator> affected, CancellationToken ct)
    {
        var ids = affected.Select(c => c.UserId).Where(id => !string.IsNullOrEmpty(id))
            .Append(ownerId).Append(actorId).Distinct();
        foreach (var id in ids) await cache.InvalidateUserAsync(id!, ct);
    }

    private static string DeniedMessage(DocumentAction action) => action switch
    {
        DocumentAction.Edit => "Você só pode visualizar este documento.",
        DocumentAction.Delete => "Só o dono pode excluir o documento.",
        DocumentAction.Manage => "Só o dono pode gerenciar colaboradores e convites.",
        _ => "Você não tem permissão para esta ação."
    };
}
