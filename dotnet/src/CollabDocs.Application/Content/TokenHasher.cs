using System.Security.Cryptography;
using System.Text;

namespace CollabDocs.Application.Content;

public static class TokenHasher
{
    /// <summary>Token aleatório de 32 bytes em base64url, sem preenchimento.</summary>
    public static string NewToken() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .Replace('+', '-').Replace('/', '_').TrimEnd('=');

    /// <summary>SHA-256 em hexadecimal minúsculo. É o que vai para o banco.</summary>
    public static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();
}
