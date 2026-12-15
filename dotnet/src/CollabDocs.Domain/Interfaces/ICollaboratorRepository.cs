using CollabDocs.Domain.Entities;

namespace CollabDocs.Domain.Interfaces;

public interface ICollaboratorRepository
{
    Task<IReadOnlyList<DocumentCollaborator>> GetByDocumentIdAsync(Guid documentId, CancellationToken cancellationToken = default);
    Task<DocumentCollaborator?> GetByIdAsync(Guid documentId, Guid collaboratorId, CancellationToken cancellationToken = default);
    /// <summary>Linha do documento que corresponde ao usuário por UserId ou por e-mail normalizado.</summary>
    Task<DocumentCollaborator?> FindAsync(Guid documentId, string? userId, string normalizedEmail, CancellationToken cancellationToken = default);
    void Add(DocumentCollaborator collaborator);
    void Remove(DocumentCollaborator collaborator);
}
