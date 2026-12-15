using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Domain.ReadModels;
using CollabDocs.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace CollabDocs.Infrastructure.Repositories;

public class DocumentRepository(AppDbContext context) : IDocumentRepository
{
    private const char LikeEscape = '\\';

    public Task<Document?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
        => context.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

    public async Task<IReadOnlyList<DocumentListRow>> ListForUserAsync(
        string userId, string email, string? search, int limit, CancellationToken cancellationToken = default)
    {
        // Passo 1: papéis do usuário em documentos de outros (por UserId ou e-mail convidado).
        var mine = await context.DocumentCollaborators.AsNoTracking()
            .Where(c => c.UserId == userId || (email != "" && c.UserEmail == email))
            .Select(c => new { c.DocumentId, c.Permission })
            .ToListAsync(cancellationToken);
        var roles = mine.GroupBy(m => m.DocumentId)
            .ToDictionary(g => g.Key, g => g.Max(m => Document.EffectiveRole(m.Permission)));
        var sharedIds = roles.Keys.ToList();

        var query = context.Documents.AsNoTracking()
            .Where(d => d.OwnerId == userId || sharedIds.Contains(d.Id));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{EscapeLike(search.Trim())}%";
            query = query.Where(d =>
                EF.Functions.ILike(d.Title, pattern, "\\") || EF.Functions.ILike(d.PlainText, pattern, "\\"));
        }

        var rows = await query
            .OrderByDescending(d => d.UpdatedAt)
            .Take(limit)
            .Select(d => new
            {
                d.Id, d.Title, d.OwnerId, d.Visibility, d.Version, d.CreatedAt, d.UpdatedAt,
                Excerpt = d.PlainText.Substring(0, Math.Min(d.PlainText.Length, 160)),
                OwnerName = context.Users.Where(u => u.Id == d.OwnerId).Select(u => u.Name).FirstOrDefault(),
                Count = context.DocumentCollaborators.Count(c => c.DocumentId == d.Id)
            })
            .ToListAsync(cancellationToken);

        return rows.Select(r => new DocumentListRow(
            r.Id, r.Title, r.Excerpt, r.Visibility, r.OwnerId, r.OwnerName, r.Version, r.CreatedAt, r.UpdatedAt, r.Count,
            Document.RoleFor(r.OwnerId, userId, roles.TryGetValue(r.Id, out var p) ? p : null))).ToList();
    }

    public Task<int> CountOwnedAsync(string ownerId, CancellationToken cancellationToken = default)
        => context.Documents.CountAsync(d => d.OwnerId == ownerId, cancellationToken);

    public Task AddAsync(Document document, CancellationToken cancellationToken = default)
    {
        context.Documents.Add(document);
        return Task.CompletedTask; // quem confirma é o IUnitOfWork, junto com o outbox
    }

    public async Task DeleteAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var doc = await context.Documents.FirstOrDefaultAsync(d => d.Id == id, cancellationToken);
        if (doc is null)
        {
            await context.SaveChangesAsync(cancellationToken); // ainda grava o outbox enfileirado
            return; // já apagado: idempotente
        }

        context.Documents.Remove(doc);
        try
        {
            await context.SaveChangesAsync(cancellationToken);
        }
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
            // No Neon a conexão pode cair logo depois do commit, antes de o EF receber a confirmação.
            // Limpa o rastreador e confere o estado real do banco.
            context.ChangeTracker.Clear();
            var stillExists = await context.Documents.AsNoTracking()
                .AnyAsync(d => d.Id == id, cancellationToken);
            if (stillExists) throw; // falha de verdade: o documento continua lá
        }
    }

    /// <summary>Escapa %, _ e a própria barra para a busca tratar o texto digitado como literal.</summary>
    internal static string EscapeLike(string text) =>
        text.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
