namespace CollabDocs.API.Http;

/// <summary>Formato único de erro: { error, code }.</summary>
public sealed record ApiError(string Error, string Code);
