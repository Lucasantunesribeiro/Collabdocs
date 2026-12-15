using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using CollabDocs.Domain.Exceptions;

namespace CollabDocs.Application.Content;

public static partial class ContentRules
{
    public const int MaxContentBytes = 1024 * 1024;
    public const int MaxYjsStateBytes = 2 * 1024 * 1024;
    public const int MaxTitleLength = 200;
    public const int ExcerptLength = 160;

    public static string ValidateTitle(string? title)
    {
        var trimmed = (title ?? string.Empty).Trim();
        if (trimmed.Length is 0 or > MaxTitleLength)
            throw new ValidationException($"O título deve ter de 1 a {MaxTitleLength} caracteres.", "TITULO_INVALIDO");
        return trimmed;
    }

    /// <summary>Confere o tamanho do HTML bruto, antes de gastar CPU sanitizando.</summary>
    public static void EnsureContentSize(string content)
    {
        // UTF-8 ocupa no máximo 3 bytes por unidade UTF-16; só conta de verdade quando passa do limite barato.
        if (content.Length > MaxContentBytes ||
            (content.Length > MaxContentBytes / 3 && Encoding.UTF8.GetByteCount(content) > MaxContentBytes))
            throw new ValidationException("O conteúdo passa de 1 MB.", "CONTEUDO_MUITO_GRANDE");
    }

    public static byte[] DecodeYjsState(string base64)
    {
        // Cada 4 caracteres base64 rendem 3 bytes; barra cedo o que claramente passa do limite.
        if (base64.Length > MaxYjsStateBytes / 3 * 4 + 8)
            throw new ValidationException("O estado Yjs passa de 2 MB.", "ESTADO_YJS_MUITO_GRANDE");

        var buffer = new byte[base64.Length / 4 * 3 + 3];
        if (!Convert.TryFromBase64String(base64, buffer, out var written))
            throw new ValidationException("O estado Yjs não está em base64 válido.", "ESTADO_YJS_INVALIDO");
        if (written > MaxYjsStateBytes)
            throw new ValidationException("O estado Yjs passa de 2 MB.", "ESTADO_YJS_MUITO_GRANDE");
        return buffer.AsSpan(0, written).ToArray();
    }

    /// <summary>Texto puro do HTML já sanitizado: usado em busca e no resumo do painel.</summary>
    public static string ToPlainText(string sanitizedHtml)
    {
        if (string.IsNullOrEmpty(sanitizedHtml)) return string.Empty;
        var spaced = BlockBoundary().Replace(sanitizedHtml, " ");
        var stripped = AnyTag().Replace(spaced, string.Empty);
        var decoded = WebUtility.HtmlDecode(stripped);
        return Whitespace().Replace(decoded, " ").Trim();
    }

    [GeneratedRegex(@"</(p|h[1-6]|li|tr|td|th|blockquote|pre|div|ul|ol|table)>|<br\s*/?>|<hr\s*/?>", RegexOptions.IgnoreCase)]
    private static partial Regex BlockBoundary();

    [GeneratedRegex("<[^>]*>")]
    private static partial Regex AnyTag();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
}
