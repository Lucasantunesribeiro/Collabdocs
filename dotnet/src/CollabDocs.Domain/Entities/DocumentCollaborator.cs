using CollabDocs.Domain.Enums;

namespace CollabDocs.Domain.Entities;

public class DocumentCollaborator
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DocumentId { get; set; }
    /// <summary>Nulo enquanto o convidado ainda não fez login; é ligado pelo e-mail no primeiro acesso.</summary>
    public string? UserId { get; set; }
    /// <summary>Sempre minúsculo e sem espaços.</summary>
    public string UserEmail { get; set; } = string.Empty;
    public string? Name { get; set; }
    public Permission Permission { get; set; }
    public DateTime GrantedAt { get; set; }

    public bool Matches(string userId, string normalizedEmail) =>
        (!string.IsNullOrEmpty(UserId) && UserId == userId) ||
        (normalizedEmail.Length > 0 && Emails.Normalize(UserEmail) == normalizedEmail);
}
