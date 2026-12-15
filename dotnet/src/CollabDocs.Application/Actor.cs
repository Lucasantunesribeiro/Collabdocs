using CollabDocs.Domain;

namespace CollabDocs.Application;

/// <summary>Quem faz a requisição, extraído do JWT (nunca do corpo).</summary>
public sealed record Actor(string Id, string Email, string Name)
{
    public const string GuestPrefix = "guest-";

    public bool IsGuest => Id.StartsWith(GuestPrefix, StringComparison.Ordinal);

    public static Actor Create(string id, string? email, string? name) =>
        new(id, Emails.Normalize(email), string.IsNullOrWhiteSpace(name) ? "Usuário" : name.Trim());
}
