using CollabDocs.Domain.Entities;
using CollabDocs.Domain.ReadModels;

namespace CollabDocs.Domain.Interfaces;

public interface IDocumentRepository
{
    Task<Document?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);

    /// <summary>Documentos do painel: próprios ou compartilhados (por UserId ou e-mail). Públicos de terceiros ficam de fora.</summary>
    Task<IReadOnlyList<DocumentListRow>> ListForUserAsync(
        string userId, string email, string? search, int limit, CancellationToken cancellationToken = default);

    Task<int> CountOwnedAsync(string ownerId, CancellationToken cancellationToken = default);

    /// <summary>Apenas enfileira no change tracker; quem confirma é <see cref="IUnitOfWork"/>.</summary>
    Task AddAsync(Document document, CancellationToken cancellationToken = default);

    /// <summary>Remove e confirma (junto com o que estiver enfileirado). Idempotente.</summary>
    Task DeleteAsync(Guid id, CancellationToken cancellationToken = default);
}
