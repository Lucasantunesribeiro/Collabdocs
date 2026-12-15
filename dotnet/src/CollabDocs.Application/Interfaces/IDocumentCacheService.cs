using CollabDocs.Application.DTOs;

namespace CollabDocs.Application.Interfaces;

public interface IDocumentCacheService
{
    Task<List<DocumentSummaryDto>?> GetDocumentsAsync(string userId, CancellationToken ct = default);
    Task SetDocumentsAsync(string userId, List<DocumentSummaryDto> documents, CancellationToken ct = default);
    Task InvalidateUserAsync(string userId, CancellationToken ct = default);
}
