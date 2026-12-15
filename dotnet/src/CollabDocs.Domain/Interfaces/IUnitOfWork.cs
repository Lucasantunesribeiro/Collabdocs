namespace CollabDocs.Domain.Interfaces;

public interface IUnitOfWork
{
    /// <summary>Confirma, numa só transação, tudo que os repositórios enfileiraram (inclusive o outbox).</summary>
    Task SaveChangesAsync(CancellationToken cancellationToken = default);
}
