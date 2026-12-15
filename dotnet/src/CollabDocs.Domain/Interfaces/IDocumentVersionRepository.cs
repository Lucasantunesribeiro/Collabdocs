using CollabDocs.Domain.Entities;

namespace CollabDocs.Domain.Interfaces;

public interface IDocumentVersionRepository
{
    public const int MaxPerDocument = 50;

    void Add(DocumentVersion version);
    Task<DocumentVersion?> GetLatestAsync(Guid documentId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<DocumentVersion>> ListAsync(Guid documentId, int limit, CancellationToken cancellationToken = default);
    Task<DocumentVersion?> GetAsync(Guid documentId, Guid versionId, CancellationToken cancellationToken = default);
    /// <summary>Mantém só as <paramref name="keep"/> mais novas. Executa direto no banco.</summary>
    Task PruneAsync(Guid documentId, int keep, CancellationToken cancellationToken = default);
}
