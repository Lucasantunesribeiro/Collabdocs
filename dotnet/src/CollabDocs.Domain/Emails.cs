namespace CollabDocs.Domain;

public static class Emails
{
    /// <summary>E-mail é sempre comparado em minúsculas e sem espaços (contrato, seção 1).</summary>
    public static string Normalize(string? email) => (email ?? string.Empty).Trim().ToLowerInvariant();

    public static bool IsValid(string email) =>
        email.Length is > 3 and <= 254 &&
        email.Count(c => c == '@') == 1 &&
        !email.Any(char.IsWhiteSpace) &&
        email.IndexOf('@') > 0 &&
        email.LastIndexOf('.') > email.IndexOf('@') + 1 &&
        !email.EndsWith('.');
}
