using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using CollabDocs.Tests.Integration.Infrastructure;
using FluentAssertions;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace CollabDocs.Tests.Integration.Api;

[Collection(ApiCollection.Name)]
public class JwtAndHealthTests(CollabDocsWebFactory factory)
{
    private async Task<HttpStatusCode> CallWith(string? token)
    {
        using var c = factory.CreateClient();
        if (token is not null) c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return (await c.GetAsync("/api/documents")).StatusCode;
    }

    private static string Unsigned(string payloadJson)
    {
        static string B64(string s) => Convert.ToBase64String(Encoding.UTF8.GetBytes(s)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        return $"{B64("{\"alg\":\"none\",\"typ\":\"JWT\"}")}.{B64(payloadJson)}.";
    }

    private static string SignedWith(string secret, IEnumerable<System.Security.Claims.Claim> claims)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var jwt = new JwtSecurityToken("collabdocs-web", "collabdocs-api", claims,
            expires: DateTime.UtcNow.AddHours(1), signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }

    [Fact]
    public async Task Valid_token_is_accepted() =>
        (await CallWith(CollabDocsWebFactory.SignJwt("u-1", "u1@teste.com", "U1", "github"))).Should().Be(HttpStatusCode.OK);

    [Fact]
    public async Task Missing_token_is_rejected_with_json_error()
    {
        using var c = factory.CreateClient();
        var res = await c.GetAsync("/api/documents");
        res.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await res.JsonAsync()).GetProperty("code").GetString().Should().Be("NAO_AUTENTICADO");
    }

    [Fact]
    public async Task Wrong_audience_is_rejected() =>
        (await CallWith(CollabDocsWebFactory.SignJwt("u-1", "u1@teste.com", "U1", "github", audience: "outra-api"))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Wrong_issuer_is_rejected() =>
        (await CallWith(CollabDocsWebFactory.SignJwt("u-1", "u1@teste.com", "U1", "github", issuer: "outro-emissor"))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Token_without_expiration_is_rejected() =>
        (await CallWith(CollabDocsWebFactory.SignJwt("u-1", "u1@teste.com", "U1", "github", omitExpiration: true))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Expired_token_is_rejected() =>
        (await CallWith(CollabDocsWebFactory.SignJwt("u-1", "u1@teste.com", "U1", "github", expires: DateTime.UtcNow.AddMinutes(-10)))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Hs512_token_is_rejected() =>
        (await CallWith(CollabDocsWebFactory.SignJwt("u-1", "u1@teste.com", "U1", "github", algorithm: SecurityAlgorithms.HmacSha512))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Token_signed_with_other_secret_is_rejected() =>
        (await CallWith(SignedWith("another-completely-different-secret-0123456789", [new("sub", "u-1")]))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Alg_none_token_is_rejected()
    {
        var exp = DateTimeOffset.UtcNow.AddHours(1).ToUnixTimeSeconds();
        var token = Unsigned($"{{\"sub\":\"u-1\",\"iss\":\"collabdocs-web\",\"aud\":\"collabdocs-api\",\"exp\":{exp}}}");
        (await CallWith(token)).Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Token_without_subject_is_rejected() =>
        (await CallWith(SignedWith(CollabDocsWebFactory.TestJwtSecret, [new("email", "a@b.com")]))).Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task Liveness_is_anonymous_and_readiness_checks_database()
    {
        using var c = factory.CreateClient();
        var live = await c.GetAsync("/api/health");
        live.StatusCode.Should().Be(HttpStatusCode.OK);
        (await live.JsonAsync()).GetProperty("status").GetString().Should().Be("ok");

        (await c.GetAsync("/api/health/db")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Malformed_body_never_leaks_exception_details()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var res = await c.PostAsync("/api/documents", new StringContent("{ isso não é json", Encoding.UTF8, "application/json"));
        ((int)res.StatusCode).Should().BeInRange(400, 499);
        var body = await res.Content.ReadAsStringAsync();
        body.Should().NotContain("JsonException").And.NotContain("   at ");
    }
}
