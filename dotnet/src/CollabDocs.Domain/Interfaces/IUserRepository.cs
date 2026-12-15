using CollabDocs.Domain.Entities;

namespace CollabDocs.Domain.Interfaces;

public interface IUserRepository
{
    Task<User?> GetByIdAsync(string id, CancellationToken cancellationToken = default);
    Task<Dictionary<string, User>> GetByIdsAsync(IEnumerable<string> ids, CancellationToken cancellationToken = default);
    Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken = default);

    /// <summary>
    /// Upsert atômico do usuário e ligação dos colaboradores sem UserId cujo e-mail bate.
    /// Grava direto no banco (não usa o change tracker).
    /// </summary>
    Task SyncAsync(string id, string normalizedEmail, string name, string provider, CancellationToken cancellationToken = default);

    /// <summary>Apaga em lote visitantes criados antes de <paramref name="cutoff"/>, com seus documentos. Devolve quantos usuários saíram.</summary>
    Task<int> DeleteStaleGuestsAsync(DateTime cutoff, string exceptUserId, int batchSize, CancellationToken cancellationToken = default);
}
