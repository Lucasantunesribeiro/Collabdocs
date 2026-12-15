using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CollabDocs.Infrastructure.Repositories;

public class InviteRepository(AppDbContext context) : IInviteRepository
{
    public void Add(DocumentInvite invite) => context.DocumentInvites.Add(invite);

    public async Task<IReadOnlyList<DocumentInvite>> ListActiveAsync(Guid documentId, DateTime now, CancellationToken cancellationToken = default)
        => await context.DocumentInvites.AsNoTracking()
            .Where(i => i.DocumentId == documentId && i.RevokedAt == null && i.ExpiresAt > now)
            .OrderByDescending(i => i.CreatedAt)
            .ToListAsync(cancellationToken);

    public Task<DocumentInvite?> GetByIdAsync(Guid documentId, Guid inviteId, CancellationToken cancellationToken = default)
        => context.DocumentInvites.FirstOrDefaultAsync(i => i.DocumentId == documentId && i.Id == inviteId, cancellationToken);

    public Task<DocumentInvite?> GetByTokenHashAsync(string tokenHash, CancellationToken cancellationToken = default)
        => context.DocumentInvites.FirstOrDefaultAsync(i => i.TokenHash == tokenHash, cancellationToken);
}
