using CollabDocs.Domain.Entities;

namespace CollabDocs.Domain.Interfaces;

public interface IInviteRepository
{
    void Add(DocumentInvite invite);
    Task<IReadOnlyList<DocumentInvite>> ListActiveAsync(Guid documentId, DateTime now, CancellationToken cancellationToken = default);
    Task<DocumentInvite?> GetByIdAsync(Guid documentId, Guid inviteId, CancellationToken cancellationToken = default);
    Task<DocumentInvite?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default);
}
