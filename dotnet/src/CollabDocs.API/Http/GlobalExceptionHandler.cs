using CollabDocs.Domain.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Http.Features;

namespace CollabDocs.API.Http;

/// <summary>
/// Converte exceções de domínio em { error, code }. Qualquer outra exceção vira 500 genérico:
/// o detalhe vai para o log, nunca para o cliente.
/// </summary>
public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        ApiError body;
        int status;

        switch (exception)
        {
            case AppException app:
                status = app.StatusCode;
                body = new ApiError(app.Message, app.Code);
                logger.LogInformation("Requisição recusada {Status} {Code} em {Path}", status, app.Code, context.Request.Path);
                break;
            case BadHttpRequestException bad:
                status = bad.StatusCode == StatusCodes.Status413PayloadTooLarge ? 413 : 400;
                body = status == 413
                    ? new ApiError("O corpo da requisição é grande demais.", "CORPO_MUITO_GRANDE")
                    : new ApiError("Requisição malformada.", "REQUISICAO_INVALIDA");
                break;
            case OperationCanceledException when context.RequestAborted.IsCancellationRequested:
                return true; // cliente desistiu; nada a responder
            default:
                status = StatusCodes.Status500InternalServerError;
                body = new ApiError("Erro interno. Tente novamente em instantes.", "ERRO_INTERNO");
                logger.LogError(exception, "Erro não tratado em {Method} {Path}", context.Request.Method, context.Request.Path);
                break;
        }

        if (context.Response.HasStarted) return true;
        context.Response.StatusCode = status;
        await context.Response.WriteAsJsonAsync(body, ct);
        return true;
    }
}
