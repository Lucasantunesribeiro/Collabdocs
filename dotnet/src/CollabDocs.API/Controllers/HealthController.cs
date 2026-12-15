using CollabDocs.Infrastructure.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CollabDocs.API.Controllers;

[ApiController]
[AllowAnonymous]
public class HealthController(AppDbContext db, ILogger<HealthController> logger) : ControllerBase
{
    /// <summary>Liveness: não toca no banco, para o keep-alive não manter o Neon acordado.</summary>
    [HttpGet("/api/health")]
    [HttpGet("/health")]
    public IActionResult Live() => Ok(new { status = "ok" });

    /// <summary>Readiness: confere a conexão com o banco.</summary>
    [HttpGet("/api/health/db")]
    public async Task<IActionResult> Database(CancellationToken ct)
    {
        try
        {
            var ok = await db.Database.CanConnectAsync(ct);
            return ok
                ? Ok(new { status = "ok", database = "ok" })
                : StatusCode(503, new { status = "degraded", database = "unavailable" });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Health check do banco falhou");
            return StatusCode(503, new { status = "degraded", database = "unavailable" });
        }
    }
}
