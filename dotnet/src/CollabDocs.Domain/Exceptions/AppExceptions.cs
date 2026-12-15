namespace CollabDocs.Domain.Exceptions;

/// <summary>
/// Erro de negócio com status HTTP e código estável. O handler global converte
/// em <c>{ "error": "...", "code": "..." }</c>; a mensagem é sempre segura para o cliente.
/// </summary>
public abstract class AppException(int statusCode, string code, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
    public string Code { get; } = code;
}

public sealed class NotFoundException(string message = "Recurso não encontrado.", string code = "NAO_ENCONTRADO")
    : AppException(404, code, message);

public sealed class ForbiddenException(string message = "Você não tem permissão para esta ação.", string code = "SEM_PERMISSAO")
    : AppException(403, code, message);

public sealed class ValidationException(string message, string code = "VALIDACAO")
    : AppException(400, code, message);

public sealed class ConflictException(string message, string code = "CONFLITO")
    : AppException(409, code, message);

public sealed class UnauthorizedException(string message = "Autenticação necessária.", string code = "NAO_AUTENTICADO")
    : AppException(401, code, message);
