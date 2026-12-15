using CollabDocs.API.Auth;
using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace CollabDocs.Tests.Unit.Auth;

public class JwtSettingsTests
{
    private static IConfiguration Config(string? secret) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(secret is null ? [] : new Dictionary<string, string?> { ["Jwt:Secret"] = secret })
            .Build();

    [Fact]
    public void Missing_secret_stops_startup() =>
        FluentActions.Invoking(() => JwtSettings.RequireSecret(Config(null)))
            .Should().Throw<InvalidOperationException>().WithMessage("*Jwt:Secret*");

    [Fact]
    public void Short_secret_stops_startup() =>
        FluentActions.Invoking(() => JwtSettings.RequireSecret(Config("curto")))
            .Should().Throw<InvalidOperationException>().WithMessage("*32*");

    [Theory]
    [InlineData("CHANGE-THIS-IN-PRODUCTION-USE-ENV-VAR-32-CHARS-MIN")]
    [InlineData("this-is-an-example-secret-with-more-than-32-chars")]
    public void Placeholder_secret_stops_startup(string secret) =>
        FluentActions.Invoking(() => JwtSettings.RequireSecret(Config(secret)))
            .Should().Throw<InvalidOperationException>().WithMessage("*exemplo*");

    [Fact]
    public void Valid_secret_is_returned()
    {
        const string s = "k9v2-real-signing-key-with-32-plus-chars-0001";
        JwtSettings.RequireSecret(Config(s)).Should().Be(s);
    }

    [Fact]
    public void Parameters_pin_hs256_issuer_audience_and_expiration()
    {
        var p = JwtSettings.Parameters("k9v2-real-signing-key-with-32-plus-chars-0001");
        p.ValidAlgorithms.Should().Equal("HS256");
        p.ValidIssuer.Should().Be("collabdocs-web");
        p.ValidAudience.Should().Be("collabdocs-api");
        p.RequireExpirationTime.Should().BeTrue();
        p.ClockSkew.Should().Be(TimeSpan.FromSeconds(60));
    }
}
