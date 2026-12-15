using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CollabDocs.Infrastructure.Repositories;

public class UserRepository(AppDbContext context) : IUserRepository
{
    public Task<User?> GetByIdAsync(string id, CancellationToken cancellationToken = default)
        => context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, cancellationToken);

    public async Task<Dictionary<string, User>> GetByIdsAsync(IEnumerable<string> ids, CancellationToken cancellationToken = default)
    {
        var list = ids.Distinct().ToList();
        return await context.Users.AsNoTracking()
            .Where(u => list.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, cancellationToken);
    }

    public Task<User?> GetByEmailAsync(string normalizedEmail, CancellationToken cancellationToken = default)
        => context.Users.AsNoTracking()
            .Where(u => u.Email == normalizedEmail)
            .OrderBy(u => u.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task SyncAsync(
        string id, string normalizedEmail, string name, string provider, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;

        // Upsert atômico: duas requisições do mesmo usuário logando ao mesmo tempo não brigam pela chave.
        await context.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "Users" ("Id", "Email", "Name", "Provider", "CreatedAt", "UpdatedAt")
            VALUES ({id}, {normalizedEmail}, {name}, {provider}, {now}, {now})
            ON CONFLICT ("Id") DO UPDATE
            SET "Email" = EXCLUDED."Email", "Name" = EXCLUDED."Name",
                "Provider" = EXCLUDED."Provider", "UpdatedAt" = EXCLUDED."UpdatedAt"
            """, cancellationToken);

        // Convites feitos por e-mail antes de a pessoa existir passam a apontar para a conta.
        if (normalizedEmail.Length > 0)
        {
            await context.DocumentCollaborators
                .Where(c => c.UserEmail == normalizedEmail && (c.UserId == null || c.UserId == ""))
                .ExecuteUpdateAsync(s => s
                    .SetProperty(c => c.UserId, id)
                    .SetProperty(c => c.Name, c => c.Name ?? name), cancellationToken);
        }
    }

    public async Task<int> DeleteStaleGuestsAsync(
        DateTime cutoff, string exceptUserId, int batchSize, CancellationToken cancellationToken = default)
    {
        var ids = await context.Users
            .Where(u => u.Id.StartsWith(Actor_GuestPrefix) && u.CreatedAt < cutoff && u.Id != exceptUserId)
            .OrderBy(u => u.CreatedAt)
            .Select(u => u.Id)
            .Take(batchSize)
            .ToListAsync(cancellationToken);
        if (ids.Count == 0) return 0;

        // Documentos saem com versões, convites e colaboradores (cascata no banco).
        await context.Documents.Where(d => ids.Contains(d.OwnerId)).ExecuteDeleteAsync(cancellationToken);
        await context.DocumentCollaborators.Where(c => c.UserId != null && ids.Contains(c.UserId)).ExecuteDeleteAsync(cancellationToken);
        return await context.Users.Where(u => ids.Contains(u.Id)).ExecuteDeleteAsync(cancellationToken);
    }

    private const string Actor_GuestPrefix = "guest-";
}
