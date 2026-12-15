using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace CollabDocs.API.Auth;

public static class JwtSettings
{
    public const string Issuer = "collabdocs-web";
    public const string Audience = "collabdocs-api";
    public const int MinSecretLength = 32;

    private static readonly string[] PlaceholderMarkers =
    [
        "change-this", "changeme", "change_me", "your-secret", "your_secret", "example", "placeholder", "secret-here", "replace-me"
    ];

    /// <summary>Lê o segredo e recusa subir a API se estiver ausente, curto ou for valor de exemplo.</summary>
    public static string RequireSecret(IConfiguration configuration)
    {
        var secret = configuration["Jwt:Secret"];
        if (string.IsNullOrWhiteSpace(secret))
            throw new InvalidOperationException(
                "Jwt:Secret não configurado. Defina a variável de ambiente Jwt__Secret (mínimo 32 caracteres, igual ao NEXTAUTH_SECRET do frontend).");
        if (secret.Length < MinSecretLength)
            throw new InvalidOperationException(
                $"Jwt:Secret precisa ter ao menos {MinSecretLength} caracteres (tem {secret.Length}).");
        var lower = secret.ToLowerInvariant();
        if (PlaceholderMarkers.Any(lower.Contains))
            throw new InvalidOperationException(
                "Jwt:Secret parece um valor de exemplo. Defina um segredo real pela variável de ambiente Jwt__Secret.");
        return secret;
    }

    public static TokenValidationParameters Parameters(string secret) => new()
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret)),
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
        ValidateIssuer = true,
        ValidIssuer = Issuer,
        ValidateAudience = true,
        ValidAudience = Audience,
        ValidateLifetime = true,
        RequireExpirationTime = true,
        RequireSignedTokens = true,
        ClockSkew = TimeSpan.FromSeconds(60),
        NameClaimType = "name",
        RoleClaimType = "role"
    };
}
