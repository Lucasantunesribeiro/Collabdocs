using System.Net;
using System.Net.Http.Json;
using CollabDocs.Infrastructure.Data;
using CollabDocs.Tests.Integration.Infrastructure;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace CollabDocs.Tests.Integration.Api;

[Collection(ApiCollection.Name)]
public class ContentVersionsAndDemoTests(CollabDocsWebFactory factory)
{
    [Fact]
    public async Task Create_and_update_remove_script_and_javascript_links()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var dirty = "<p>oi</p><script>alert(1)</script><a href=\"javascript:alert(2)\">x</a><img src=x onerror=\"alert(3)\">";
        var id = await c.CreateDocumentAsync(content: dirty);

        var created = (await (await c.GetAsync($"/api/documents/{id}")).JsonAsync()).GetProperty("document").GetProperty("content").GetString()!;
        AssertClean(created);

        var put = await c.PutAsJsonAsync($"/api/documents/{id}", new { content = dirty });
        put.StatusCode.Should().Be(HttpStatusCode.OK);
        AssertClean((await put.JsonAsync()).GetProperty("document").GetProperty("content").GetString()!);

        static void AssertClean(string html)
        {
            html.Should().Contain("<p>oi</p>");
            html.ToLowerInvariant().Should().NotContain("<script").And.NotContain("javascript:").And.NotContain("onerror").And.NotContain("alert(");
        }
    }

    [Fact]
    public async Task Content_over_1mb_and_yjs_over_2mb_return_400_with_code()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var id = await c.CreateDocumentAsync();

        var big = await c.PutAsJsonAsync($"/api/documents/{id}", new { content = new string('a', 1024 * 1024 + 1) });
        big.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await big.JsonAsync()).GetProperty("code").GetString().Should().Be("CONTEUDO_MUITO_GRANDE");

        var yjs = Convert.ToBase64String(new byte[2 * 1024 * 1024 + 16]);
        var bigYjs = await c.PutAsJsonAsync($"/api/documents/{id}", new { yjs_state = yjs });
        bigYjs.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await bigYjs.JsonAsync()).GetProperty("code").GetString().Should().Be("ESTADO_YJS_MUITO_GRANDE");
    }

    [Fact]
    public async Task Yjs_state_roundtrips_and_excerpt_is_plain_text_up_to_160_chars()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var longText = string.Join(' ', Enumerable.Repeat("palavra", 80));
        var id = await c.CreateDocumentAsync(content: $"<h1>Título</h1><p><strong>{longText}</strong></p>");

        var state = Convert.ToBase64String([1, 2, 3, 4]);
        (await c.PutAsJsonAsync($"/api/documents/{id}", new { yjs_state = state })).StatusCode.Should().Be(HttpStatusCode.OK);
        (await (await c.GetAsync($"/api/documents/{id}")).JsonAsync()).GetProperty("document").GetProperty("yjs_state").GetString().Should().Be(state);

        var list = await (await c.GetAsync("/api/documents")).JsonAsync();
        var excerpt = list.GetProperty("documents").EnumerateArray().Single().GetProperty("excerpt").GetString()!;
        excerpt.Length.Should().BeLessThanOrEqualTo(160);
        excerpt.Should().StartWith("Título").And.NotContain("<");
    }

    [Fact]
    public async Task Search_is_case_insensitive_and_escapes_wildcards()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        await c.CreateDocumentAsync("Relatório 100% pronto");
        await c.CreateDocumentAsync("Relatório parcial");
        await c.CreateDocumentAsync("snake_case");

        async Task<int> Count(string q) =>
            (await (await c.GetAsync($"/api/documents?search={Uri.EscapeDataString(q)}")).JsonAsync()).GetProperty("count").GetInt32();

        (await Count("RELATÓRIO")).Should().Be(2);
        (await Count("100%")).Should().Be(1);
        (await Count("%")).Should().Be(1);
        (await Count("_")).Should().Be(1);
    }

    [Fact]
    public async Task Content_update_creates_automatic_version_with_previous_content()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var id = await c.CreateDocumentAsync(content: "<p>versão um</p>");

        (await c.PutAsJsonAsync($"/api/documents/{id}", new { content = "<p>versão dois</p>" })).StatusCode.Should().Be(HttpStatusCode.OK);

        var versions = (await (await c.GetAsync($"/api/documents/{id}/versions")).JsonAsync()).GetProperty("versions");
        versions.GetArrayLength().Should().Be(1);
        var versionId = versions[0].GetProperty("id").GetGuid();
        var v = (await (await c.GetAsync($"/api/documents/{id}/versions/{versionId}")).JsonAsync()).GetProperty("version");
        v.GetProperty("content").GetString().Should().Contain("versão um");

        await c.PutAsJsonAsync($"/api/documents/{id}", new { content = "<p>versão três</p>" });
        (await (await c.GetAsync($"/api/documents/{id}/versions")).JsonAsync()).GetProperty("versions").GetArrayLength().Should().Be(1);
    }

    [Fact]
    public async Task Versions_are_capped_at_50_per_document()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var id = await c.CreateDocumentAsync();
        for (var i = 0; i < 53; i++)
            (await c.PostAsJsonAsync($"/api/documents/{id}/versions", new { label = $"v{i}" })).StatusCode.Should().Be(HttpStatusCode.Created);

        (await (await c.GetAsync($"/api/documents/{id}/versions")).JsonAsync()).GetProperty("versions").GetArrayLength().Should().Be(50);
    }

    [Fact]
    public async Task Delete_removes_document_and_dependents()
    {
        using var c = factory.ClientFor(TestUser.New("owner"));
        var id = await c.CreateDocumentAsync();
        await c.AddCollaboratorAsync(id, "alguem@teste.com", "viewer");
        await c.CreateInviteAsync(id, "viewer");
        await c.PostAsJsonAsync($"/api/documents/{id}/versions", new { label = "a" });

        (await c.DeleteAsync($"/api/documents/{id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await c.GetAsync($"/api/documents/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        (await db.DocumentCollaborators.CountAsync(x => x.DocumentId == id)).Should().Be(0);
        (await db.DocumentInvites.CountAsync(x => x.DocumentId == id)).Should().Be(0);
        (await db.DocumentVersions.CountAsync(x => x.DocumentId == id)).Should().Be(0);
    }

    [Fact]
    public async Task Guest_seed_creates_three_documents_once()
    {
        using var c = factory.ClientFor(TestUser.NewGuest());

        var first = await c.PostAsync("/api/demo/seed", null);
        first.StatusCode.Should().BeOneOf(HttpStatusCode.OK, HttpStatusCode.Created);
        (await first.JsonAsync()).GetProperty("created").GetInt32().Should().Be(3);

        var second = await c.PostAsync("/api/demo/seed", null);
        (await second.JsonAsync()).GetProperty("created").GetInt32().Should().Be(0);

        (await (await c.GetAsync("/api/documents")).JsonAsync()).GetProperty("count").GetInt32().Should().Be(3);
    }

    [Fact]
    public async Task Seed_is_forbidden_for_non_guest_and_unauthorized_for_anonymous()
    {
        using var u = factory.ClientFor(TestUser.New("real"));
        var res = await u.PostAsync("/api/demo/seed", null);
        res.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await res.JsonAsync()).GetProperty("code").GetString().Should().Be("SOMENTE_VISITANTE");

        using var a = factory.AnonymousClient();
        (await a.PostAsync("/api/demo/seed", null)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Seed_cleans_up_guests_older_than_24h_but_keeps_recent_ones_and_real_users()
    {
        var oldGuest = TestUser.NewGuest();
        var recentGuest = TestUser.NewGuest();
        var real = TestUser.New("real");

        using (var c = factory.ClientFor(oldGuest)) await c.PostAsync("/api/demo/seed", null);
        using (var c = factory.ClientFor(recentGuest)) await c.PostAsync("/api/demo/seed", null);
        using (var c = factory.ClientFor(real)) await c.CreateDocumentAsync("do usuário real");

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Id == oldGuest.Sub)
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.CreatedAt, DateTime.UtcNow.AddHours(-25)));
            await db.Users.Where(u => u.Id == real.Sub)
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.CreatedAt, DateTime.UtcNow.AddDays(-90)));
        }

        using (var trigger = factory.ClientFor(TestUser.NewGuest()))
            (await trigger.PostAsync("/api/demo/seed", null)).IsSuccessStatusCode.Should().BeTrue();

        using var verify = factory.Services.CreateScope();
        var vdb = verify.ServiceProvider.GetRequiredService<AppDbContext>();
        (await vdb.Users.AnyAsync(u => u.Id == oldGuest.Sub)).Should().BeFalse();
        (await vdb.Documents.CountAsync(d => d.OwnerId == oldGuest.Sub)).Should().Be(0);
        (await vdb.Users.AnyAsync(u => u.Id == recentGuest.Sub)).Should().BeTrue();
        (await vdb.Documents.CountAsync(d => d.OwnerId == recentGuest.Sub)).Should().Be(3);
        (await vdb.Documents.CountAsync(d => d.OwnerId == real.Sub)).Should().Be(1);
    }
}
