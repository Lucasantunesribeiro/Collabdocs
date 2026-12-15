using System.IdentityModel.Tokens.Jwt;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;
using Testcontainers.PostgreSql;
using Xunit;

namespace CollabDocs.Tests.Integration.Infrastructure;

/// <summary>
/// API real sobre PostgreSQL real (Testcontainers). As migrações rodam pelo próprio startup da API,
/// então os testes também cobrem a migração sobre banco vazio. RabbitMQ e Redis ficam desligados.
/// </summary>
public class CollabDocsWebFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string TestJwtSecret = "test-signing-key-for-integration-tests-0123456789";

    private readonly PostgreSqlContainer _postgres = new PostgreSqlBuilder("postgres:16-alpine")
        .WithDatabase("collabdocs_test")
        .WithUsername("testuser")
        .WithPassword("testpassword")
        .Build();

    public string ConnectionString => _postgres.GetConnectionString();

    /// <summary>Limites de taxa; a fábrica padrão usa valores altos para não interferir nos testes.</summary>
    protected virtual (int General, int Writes) RateLimits => (100_000, 100_000);

    public async Task InitializeAsync() => await _postgres.StartAsync();

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        await _postgres.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("Jwt:Secret", TestJwtSecret);
        builder.UseSetting("ConnectionStrings:Default", _postgres.GetConnectionString());
        builder.UseSetting("RateLimit:GeneralPerMinute", RateLimits.General.ToString());
        builder.UseSetting("RateLimit:WritesPerMinute", RateLimits.Writes.ToString());

        builder.ConfigureServices(services =>
        {
            // Segurança extra: nenhum serviço de fundo (outbox/RabbitMQ) durante os testes.
            foreach (var d in services.Where(d => d.ServiceType == typeof(IHostedService)).ToList())
                services.Remove(d);
        });
    }

    public HttpClient ClientFor(TestUser user)
    {
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", user.Token());
        return client;
    }

    public HttpClient AnonymousClient() => CreateClient();

    public static string SignJwt(
        string sub, string? email = null, string? name = null, string provider = "github",
        string? issuer = "collabdocs-web", string? audience = "collabdocs-api",
        DateTime? expires = null, bool omitExpiration = false, string algorithm = SecurityAlgorithms.HmacSha256)
    {
        var secret = algorithm == SecurityAlgorithms.HmacSha256 ? TestJwtSecret : TestJwtSecret.PadRight(80, (char)120);
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var credentials = new SigningCredentials(key, algorithm);
        var claims = new List<Claim> { new("sub", sub), new("provider", provider) };
        if (email is not null) claims.Add(new Claim("email", email));
        if (name is not null) claims.Add(new Claim("name", name));

        var token = new JwtSecurityToken(
            issuer, audience, claims,
            notBefore: null,
            expires: omitExpiration ? null : expires ?? DateTime.UtcNow.AddHours(1),
            signingCredentials: credentials);
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}

public sealed record TestUser(string Sub, string Email, string Name)
{
    public static TestUser New(string prefix = "user") =>
        new($"{prefix}-{Guid.NewGuid():N}", $"{prefix}-{Guid.NewGuid():N}@teste.com", $"Pessoa {prefix}");

    public static TestUser NewGuest() => new($"guest-{Guid.NewGuid()}", $"guest-{Guid.NewGuid():N}@visitante.local", "Visitante");

    public string Token() => CollabDocsWebFactory.SignJwt(Sub, Email, Name);
}

[CollectionDefinition(Name)]
public class ApiCollection : ICollectionFixture<CollabDocsWebFactory>
{
    public const string Name = "api";
}
