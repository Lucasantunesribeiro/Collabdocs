using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CollabDocs.Infrastructure.Repositories;

public class CollaboratorRepository(AppDbContext context) : ICollaboratorRepository
{
    public async Task<IReadOnlyList<DocumentCollaborator>> GetByDocumentIdAsync(
        Guid documentId, CancellationToken cancellationToken = default)
        => await context.DocumentCollaborators
            .Where(dc => dc.DocumentId == documentId)
            .ToListAsync(cancellationToken);

    public Task<DocumentCollaborator?> GetByIdAsync(
        Guid documentId, Guid collaboratorId, CancellationToken cancellationToken = default)
        => context.DocumentCollaborators
            .FirstOrDefaultAsync(c => c.DocumentId == documentId && c.Id == collaboratorId, cancellationToken);

    public Task<DocumentCollaborator?> FindAsync(
        Guid documentId, string? userId, string normalizedEmail, CancellationToken cancellationToken = default)
        => context.DocumentCollaborators.FirstOrDefaultAsync(c =>
            c.DocumentId == documentId &&
            ((userId != null && c.UserId == userId) || (normalizedEmail != "" && c.UserEmail == normalizedEmail)),
            cancellationToken);

    public void Add(DocumentCollaborator collaborator) => context.DocumentCollaborators.Add(collaborator);

    public void Remove(DocumentCollaborator collaborator) => context.DocumentCollaborators.Remove(collaborator);
}
