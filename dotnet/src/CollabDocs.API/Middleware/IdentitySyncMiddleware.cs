using CollabDocs.API.Auth;
using CollabDocs.Application.Interfaces;
using CollabDocs.Domain;
using CollabDocs.Domain.Interfaces;
using Microsoft.Extensions.Caching.Memory;

namespace CollabDocs.API.Middleware;

/// <summary>
/// Em toda requisição autenticada garante que o usuário existe em Users e que convites feitos por e-mail
/// antes do primeiro login passam a apontar para a conta. Um cache em memória por (sub, e-mail, nome)
/// evita repetir o upsert a cada chamada.
/// </summary>
public sealed class IdentitySyncMiddleware(RequestDelegate next)
{
    private static readonly TimeSpan CacheTtl = TimeSpan.FromMinutes(5);

    public async Task InvokeAsync(
        HttpContext context, IMemoryCache memory, IUserRepository users,
        IDocumentCacheService listCache, ILogger<IdentitySyncMiddleware> logger)
    {
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var sub = context.User.SubjectOrNull();
            if (!string.IsNullOrWhiteSpace(sub))
            {
                var actor = context.User.ToActor();
                var key = $"identity:{actor.Id}|{actor.Email}|{actor.Name}";
                if (!memory.TryGetValue(key, out _))
                {
                    await users.SyncAsync(actor.Id, actor.Email, actor.Name, context.User.ProviderOf(), context.RequestAborted);
                    // Pode ter ganhado documentos compartilhados antes do login: a lista em cache ficou velha.
                    await listCache.InvalidateUserAsync(actor.Id, context.RequestAborted);
                    memory.Set(key, true, CacheTtl);
                    logger.LogDebug("Identidade sincronizada para {UserId}", actor.Id);
                }
            }
        }

        await next(context);
    }
}
