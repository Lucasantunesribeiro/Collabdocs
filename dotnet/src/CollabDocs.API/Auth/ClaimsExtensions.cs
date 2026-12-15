using System.Security.Claims;
using CollabDocs.Application;

namespace CollabDocs.API.Auth;

public static class ClaimsExtensions
{
    public static string? SubjectOrNull(this ClaimsPrincipal user) => user.FindFirstValue("sub");

    public static string ProviderOf(this ClaimsPrincipal user)
    {
        var sub = user.SubjectOrNull() ?? "";
        if (sub.StartsWith(Actor.GuestPrefix, StringComparison.Ordinal)) return "guest";
        var provider = user.FindFirstValue("provider");
        return string.IsNullOrWhiteSpace(provider) ? "oauth" : provider.Trim().ToLowerInvariant();
    }

    public static Actor ToActor(this ClaimsPrincipal user)
    {
        var sub = user.SubjectOrNull();
        if (string.IsNullOrWhiteSpace(sub))
            throw new CollabDocs.Domain.Exceptions.UnauthorizedException();
        return Actor.Create(sub, user.FindFirstValue("email"), user.FindFirstValue("name"));
    }
}
