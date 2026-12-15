using CollabDocs.Domain.Enums;

namespace CollabDocs.Domain.Entities;

public class Document
{
    public Guid Id { get; private set; }
    public string OwnerId { get; private set; } = string.Empty;
    public string Title { get; private set; } = string.Empty;
    /// <summary>HTML do Tiptap, já sanitizado.</summary>
    public string Content { get; private set; } = string.Empty;
    /// <summary>Texto puro (sem tags, espaços colapsados) usado em busca e resumo.</summary>
    public string PlainText { get; private set; } = string.Empty;
    /// <summary>Estado Yjs binário; nulo em documentos que ainda não passaram pelo editor colaborativo.</summary>
    public byte[]? YjsState { get; private set; }
    public Visibility Visibility { get; private set; }
    public int Version { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime UpdatedAt { get; private set; }

    private Document() { }

    public static Document Create(string ownerId, string title, string content, Visibility visibility, string plainText = "")
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(ownerId);
        ArgumentException.ThrowIfNullOrWhiteSpace(title);

        var now = DateTime.UtcNow;
        return new Document
        {
            Id = Guid.NewGuid(),
            OwnerId = ownerId,
            Title = title,
            Content = content,
            PlainText = plainText,
            Visibility = visibility,
            Version = 1,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    /// <summary>Aplica as mudanças presentes (null = não informado) e incrementa a versão.</summary>
    public void Update(string? title = null, string? content = null, string? plainText = null, byte[]? yjsState = null)
    {
        if (title is not null) Title = title;
        if (content is not null)
        {
            Content = content;
            PlainText = plainText ?? string.Empty;
        }
        if (yjsState is not null) YjsState = yjsState;
        Version++;
        UpdatedAt = DateTime.UtcNow;
    }

    /// <summary>
    /// Papel de um usuário neste documento. Compara UserId OU e-mail (convite feito antes de
    /// o convidado existir). Documento público vira viewer para qualquer usuário logado.
    /// </summary>
    public DocumentAccess GetAccess(string userId, string email, IEnumerable<DocumentCollaborator> collaborators)
    {
        if (OwnerId == userId) return new DocumentAccess(Permission.Owner);

        var normalized = Emails.Normalize(email);
        Permission? best = null;
        foreach (var c in collaborators)
        {
            if (!c.Matches(userId, normalized)) continue;
            var role = EffectiveRole(c.Permission);
            if (best is null || role > best) best = role;
        }

        if (best is not null) return new DocumentAccess(best);
        return Visibility == Visibility.Public
            ? new DocumentAccess(Permission.Viewer, ViaPublicOnly: true)
            : new DocumentAccess(null);
    }

    public bool CanView(string userId, string email, IEnumerable<DocumentCollaborator> collaborators) =>
        GetAccess(userId, email, collaborators).Allows(DocumentAction.View);

    public bool CanEdit(string userId, string email, IEnumerable<DocumentCollaborator> collaborators) =>
        GetAccess(userId, email, collaborators).Allows(DocumentAction.Edit);

    /// <summary>Papel numa listagem (só documentos próprios ou compartilhados), sem carregar as linhas de colaboração.</summary>
    public static Permission RoleFor(string ownerId, string userId, Permission? collaboratorPermission) =>
        ownerId == userId ? Permission.Owner
        : collaboratorPermission is { } p ? EffectiveRole(p)
        : Permission.Viewer;

    /// <summary>Linhas legadas com permissão "owner" em colaborador valem como editor: dono é só quem criou.</summary>
    public static Permission EffectiveRole(Permission stored) =>
        stored == Permission.Owner ? Permission.Editor : stored;
}
