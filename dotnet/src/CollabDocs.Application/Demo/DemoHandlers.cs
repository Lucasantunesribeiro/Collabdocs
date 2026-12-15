using CollabDocs.Application.Content;
using CollabDocs.Application.Interfaces;
using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using CollabDocs.Domain.Exceptions;
using CollabDocs.Domain.Interfaces;
using MediatR;
using Microsoft.Extensions.Logging;

namespace CollabDocs.Application.Demo;

public record SeedDemoCommand(Actor Actor) : IRequest<int>;

public class SeedDemoHandler(
    IDocumentRepository documents,
    IUserRepository users,
    IUnitOfWork unitOfWork,
    IContentSanitizer sanitizer,
    IDocumentCacheService cache,
    ILogger<SeedDemoHandler> logger) : IRequestHandler<SeedDemoCommand, int>
{
    public static readonly TimeSpan GuestLifetime = TimeSpan.FromHours(24);
    private const int CleanupBatchSize = 200;

    public async Task<int> Handle(SeedDemoCommand request, CancellationToken ct)
    {
        if (!request.Actor.IsGuest)
            throw new ForbiddenException("Os exemplos só existem para visitantes.", "SOMENTE_VISITANTE");

        await CleanupAsync(request.Actor, ct);

        if (await documents.CountOwnedAsync(request.Actor.Id, ct) > 0) return 0;

        foreach (var (title, html) in DemoContent.Samples)
        {
            var content = sanitizer.Sanitize(html);
            await documents.AddAsync(
                Document.Create(request.Actor.Id, title, content, Visibility.Private, ContentRules.ToPlainText(content)), ct);
        }
        await unitOfWork.SaveChangesAsync(ct);
        await cache.InvalidateUserAsync(request.Actor.Id, ct);
        return DemoContent.Samples.Count;
    }

    /// <summary>Limpeza preguiçosa: roda a cada seed, em lotes pequenos, para não pesar na requisição.</summary>
    private async Task CleanupAsync(Actor actor, CancellationToken ct)
    {
        try
        {
            var removed = await users.DeleteStaleGuestsAsync(DateTime.UtcNow - GuestLifetime, actor.Id, CleanupBatchSize, ct);
            if (removed > 0) logger.LogInformation("Visitantes antigos removidos: {Removed}", removed);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // A limpeza é secundária: falhar nela não pode impedir o visitante de receber os exemplos.
            logger.LogWarning(ex, "Falha ao limpar visitantes antigos");
        }
    }
}
