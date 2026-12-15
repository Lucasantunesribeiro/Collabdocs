using CollabDocs.Application.Content;
using CollabDocs.Domain.Exceptions;
using FluentAssertions;
using Xunit;

namespace CollabDocs.Tests.Unit.Content;

public class ContentTests
{
    private readonly HtmlContentSanitizer _sanitizer = new();

    [Fact]
    public void Sanitizer_removes_script_tags()
    {
        var html = _sanitizer.Sanitize("<p>oi</p><script>alert(1)</script>");
        html.Should().Contain("<p>oi</p>").And.NotContain("script").And.NotContain("alert");
    }

    [Theory]
    [InlineData("<a href=\"javascript:alert(1)\">x</a>")]
    [InlineData("<a href=\" JaVaScRiPt:alert(1)\">x</a>")]
    [InlineData("<a href=\"data:text/html;base64,PHNjcmlwdD4=\">x</a>")]
    public void Sanitizer_removes_dangerous_link_schemes(string input)
    {
        var html = _sanitizer.Sanitize(input);
        html.ToLowerInvariant().Should().NotContain("javascript:").And.NotContain("data:");
    }

    [Fact]
    public void Sanitizer_removes_event_handlers_and_iframes()
    {
        var html = _sanitizer.Sanitize("<img src=\"https://x.com/a.png\" onerror=\"alert(1)\"><iframe src=\"https://x.com\"></iframe>");
        html.Should().NotContain("onerror").And.NotContain("iframe");
        html.Should().Contain("https://x.com/a.png");
    }

    [Fact]
    public void Sanitizer_keeps_https_and_mailto_and_forces_rel()
    {
        var html = _sanitizer.Sanitize("<a href=\"https://exemplo.com\" target=\"_blank\">a</a><a href=\"mailto:a@b.com\">b</a>");
        html.Should().Contain("https://exemplo.com").And.Contain("mailto:a@b.com").And.Contain("noopener");
    }

    [Fact]
    public void PlainText_strips_tags_and_collapses_spaces()
    {
        ContentRules.ToPlainText("<h1>Olá</h1><p>mundo   &amp; cia</p>").Should().Be("Olá mundo & cia");
    }

    [Fact]
    public void Content_over_one_megabyte_is_rejected_with_code()
    {
        var act = () => ContentRules.EnsureContentSize(new string('a', ContentRules.MaxContentBytes + 1));
        act.Should().Throw<ValidationException>().Which.Code.Should().Be("CONTEUDO_MUITO_GRANDE");
    }

    [Fact]
    public void YjsState_over_two_megabytes_is_rejected_with_code()
    {
        var big = Convert.ToBase64String(new byte[ContentRules.MaxYjsStateBytes + 10]);
        var act = () => ContentRules.DecodeYjsState(big);
        act.Should().Throw<ValidationException>().Which.Code.Should().Be("ESTADO_YJS_MUITO_GRANDE");
    }

    [Fact]
    public void YjsState_roundtrips_valid_base64_and_rejects_garbage()
    {
        ContentRules.DecodeYjsState(Convert.ToBase64String([1, 2, 3])).Should().Equal(1, 2, 3);
        var act = () => ContentRules.DecodeYjsState("***não é base64***");
        act.Should().Throw<ValidationException>().Which.Code.Should().Be("ESTADO_YJS_INVALIDO");
    }

    [Fact]
    public void Title_is_trimmed_and_limited()
    {
        ContentRules.ValidateTitle("  Meu doc ").Should().Be("Meu doc");
        var empty = () => ContentRules.ValidateTitle("   ");
        empty.Should().Throw<ValidationException>();
        var tooLong = () => ContentRules.ValidateTitle(new string('x', ContentRules.MaxTitleLength + 1));
        tooLong.Should().Throw<ValidationException>();
    }

    [Fact]
    public void Invite_token_is_base64url_and_only_hash_is_stable()
    {
        var token = TokenHasher.NewToken();
        token.Should().MatchRegex("^[A-Za-z0-9_-]{43}$");
        TokenHasher.NewToken().Should().NotBe(token);
        var hash = TokenHasher.Hash(token);
        hash.Should().MatchRegex("^[0-9a-f]{64}$").And.NotBe(token);
        TokenHasher.Hash(token).Should().Be(hash);
    }
}
