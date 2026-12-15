using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CollabDocs.Infrastructure.Repositories;

public class DocumentVersionRepository(AppDbContext context) : IDocumentVersionRepository
{
    public void Add(DocumentVersion version) => context.DocumentVersions.Add(version);

    public Task<DocumentVersion?> GetLatestAsync(Guid documentId, CancellationToken cancellationToken = default)
        => context.DocumentVersions.AsNoTracking()
            .Where(v => v.DocumentId == documentId)
            .OrderByDescending(v => v.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<DocumentVersion>> ListAsync(Guid documentId, int limit, CancellationToken cancellationToken = default)
        => await context.DocumentVersions.AsNoTracking()
            .Where(v => v.DocumentId == documentId)
            .OrderByDescending(v => v.CreatedAt).ThenByDescending(v => v.Id)
            .Take(limit)
            .Select(v => new DocumentVersion
            {
                // Sem Content: a lista não precisa carregar até 50 documentos inteiros.
                Id = v.Id, DocumentId = v.DocumentId, Version = v.Version, Title = v.Title, Label = v.Label,
                CreatedAt = v.CreatedAt, CreatedBy = v.CreatedBy, CreatedByName = v.CreatedByName
            })
            .ToListAsync(cancellationToken);

    public Task<DocumentVersion?> GetAsync(Guid documentId, Guid versionId, CancellationToken cancellationToken = default)
        => context.DocumentVersions.AsNoTracking()
            .FirstOrDefaultAsync(v => v.DocumentId == documentId && v.Id == versionId, cancellationToken);

    public async Task PruneAsync(Guid documentId, int keep, CancellationToken cancellationToken = default)
    {
        var keepIds = context.DocumentVersions
            .Where(v => v.DocumentId == documentId)
            .OrderByDescending(v => v.CreatedAt).ThenByDescending(v => v.Id)
            .Take(keep)
            .Select(v => v.Id);

        await context.DocumentVersions
            .Where(v => v.DocumentId == documentId && !keepIds.Contains(v.Id))
            .ExecuteDeleteAsync(cancellationToken);
    }
}
