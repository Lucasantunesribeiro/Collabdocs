using AngleSharp.Dom;
using CollabDocs.Application.Interfaces;
using Ganss.Xss;

namespace CollabDocs.Application.Content;

/// <summary>
/// Lista de permissões para o HTML do Tiptap. Uma instância por thread: o HtmlSanitizer
/// não promete segurança de thread depois de configurado.
/// </summary>
public sealed class HtmlContentSanitizer : IContentSanitizer
{
    private static readonly string[] Tags =
    [
        "p", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "s", "u", "code", "pre",
        "blockquote", "ul", "ol", "li", "a", "img", "table", "thead", "tbody", "tr", "th", "td",
        "hr", "br", "span", "mark", "sub", "sup"
    ];

    private static readonly string[] Attributes =
    [
        "href", "target", "rel", "src", "alt", "title", "colspan", "rowspan", "colwidth",
        "style", "data-color", "data-type", "data-checked"
    ];

    private readonly ThreadLocal<HtmlSanitizer> _sanitizer = new(Build);

    public string Sanitize(string html) =>
        string.IsNullOrEmpty(html) ? string.Empty : _sanitizer.Value!.Sanitize(html);

    private static HtmlSanitizer Build()
    {
        var s = new HtmlSanitizer();
        s.AllowedTags.Clear();
        foreach (var t in Tags) s.AllowedTags.Add(t);
        s.AllowedAttributes.Clear();
        foreach (var a in Attributes) s.AllowedAttributes.Add(a);
        s.AllowedSchemes.Clear();
        foreach (var scheme in new[] { "http", "https", "mailto" }) s.AllowedSchemes.Add(scheme);
        s.AllowedCssProperties.Clear();
        foreach (var p in new[] { "text-align", "color", "background-color" }) s.AllowedCssProperties.Add(p);
        s.AllowDataAttributes = false;

        s.PostProcessNode += (_, e) =>
        {
            if (e.Node is not IElement el || el.LocalName != "a") return;
            if (el.GetAttribute("target") is { } target && target != "_blank") el.RemoveAttribute("target");
            el.SetAttribute("rel", "noopener noreferrer");
        };
        return s;
    }
}
