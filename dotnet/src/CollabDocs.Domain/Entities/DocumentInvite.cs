using CollabDocs.Domain.Enums;

namespace CollabDocs.Domain.Entities;

public class DocumentInvite
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DocumentId { get; set; }
    /// <summary>SHA-256 (hex minúsculo) do token. O token puro nunca é persistido.</summary>
    public string TokenHash { get; set; } = string.Empty;
    public Permission Role { get; set; }
    public string CreatedBy { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public int Uses { get; set; }

    public bool IsActive(DateTime now) => RevokedAt is null && ExpiresAt > now;
}
