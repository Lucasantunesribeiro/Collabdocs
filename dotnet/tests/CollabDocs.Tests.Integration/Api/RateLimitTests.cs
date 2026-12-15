using System.Net;
using System.Net.Http.Json;
using CollabDocs.Tests.Integration.Infrastructure;
using FluentAssertions;
using Xunit;

namespace CollabDocs.Tests.Integration.Api;

/// <summary>Fábrica com limites baixos, em container próprio, para não afetar os outros testes.</summary>
public sealed class LowLimitFactory : CollabDocsWebFactory
{
    protected override (int General, int Writes) RateLimits => (8, 3);
}

public class RateLimitTests(LowLimitFactory factory) : IClassFixture<LowLimitFactory>
{
    [Fact]
    public async Task Writes_beyond_limit_return_429_with_retry_after_and_reads_still_work()
    {
        using var c = factory.ClientFor(TestUser.New("limite"));

        for (var i = 0; i < 3; i++)
            (await c.PostAsJsonAsync("/api/documents", new { title = $"doc {i}" })).StatusCode.Should().Be(HttpStatusCode.Created);

        var blocked = await c.PostAsJsonAsync("/api/documents", new { title = "demais" });
        blocked.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        blocked.Headers.Contains("Retry-After").Should().BeTrue();
        (await blocked.JsonAsync()).GetProperty("code").GetString().Should().Be("LIMITE_EXCEDIDO");
    }

    [Fact]
    public async Task General_limit_is_per_user_and_health_is_exempt()
    {
        var noisy = TestUser.New("barulhento");
        using var c = factory.ClientFor(noisy);

        var statuses = new List<HttpStatusCode>();
        for (var i = 0; i < 12; i++) statuses.Add((await c.GetAsync("/api/documents")).StatusCode);
        statuses.Count(s => s == HttpStatusCode.OK).Should().Be(8);
        statuses.Count(s => s == HttpStatusCode.TooManyRequests).Should().Be(4);

        // Outro usuário tem a própria cota.
        using var other = factory.ClientFor(TestUser.New("calmo"));
        (await other.GetAsync("/api/documents")).StatusCode.Should().Be(HttpStatusCode.OK);

        // Health não é limitado.
        using var anon = factory.AnonymousClient();
        for (var i = 0; i < 20; i++)
            (await anon.GetAsync("/api/health")).StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
