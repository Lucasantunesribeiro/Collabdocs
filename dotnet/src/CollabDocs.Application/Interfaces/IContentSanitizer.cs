namespace CollabDocs.Application.Interfaces;

public interface IContentSanitizer
{
    /// <summary>Remove tudo que não seja HTML de edição seguro (scripts, handlers, esquemas perigosos).</summary>
    string Sanitize(string html);
}
