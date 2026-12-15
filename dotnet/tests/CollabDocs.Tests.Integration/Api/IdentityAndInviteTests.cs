using System.Net;
using System.Net.Http.Json;
using CollabDocs.Application.Content;
using CollabDocs.Infrastructure.Data;
using CollabDocs.Tests.Integration.Infrastructure;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace CollabDocs.Tests.Integration.Api;

[Collection(ApiCollection.Name)]
public class IdentityAndInviteTests(CollabDocsWebFactory factory)
{
    [Fact]
    public async Task Collaborator_invited_by_email_before_existing_can_edit_after_login()
    {
        var owner = TestUser.New("owner");
        var invitee = TestUser.New("convidada");
        using var o = factory.ClientFor(owner);
        var id = await o.CreateDocumentAsync();

        // E-mail com caixa mista e espaços: deve ser normalizado.
        (await o.AddCollaboratorAsync(id, $"  {invitee.Email.ToUpperInvariant()} ", "editor")).StatusCode.Should().Be(HttpStatusCode.Created);

        using var c = factory.ClientFor(invitee);
        var put = await c.PutAsJsonAsync($"/api/documents/{id}", new { content = "<p>escrito pela convidada</p>" });
        put.StatusCode.Should().Be(HttpStatusCode.OK);
        (await c.RoleOfAsync(id)).Should().Be("editor");

        var collaborators = (await (await o.GetAsync($"/api/documents/{id}/collaborators")).JsonAsync()).GetProperty("collaborators");
        collaborators.EnumerateArray().Single().GetProperty("user_id").GetString().Should().Be(invitee.Sub);
    }

    [Fact]
    public async Task Owner_cannot_add_own_email_and_duplicate_email_updates_role()
    {
        var owner = TestUser.New("owner");
        var other = TestUser.New("other");
        using var o = factory.ClientFor(owner);
        var id = await o.CreateDocumentAsync();

        var self = await o.AddCollaboratorAsync(id, owner.Email, "editor");
        self.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await self.JsonAsync()).GetProperty("code").GetString().Should().Be("DONO_JA_TEM_ACESSO");

        await o.AddCollaboratorAsync(id, other.Email, "viewer");
        await o.AddCollaboratorAsync(id, other.Email, "editor");
        using var c = factory.ClientFor(other);
        (await c.RoleOfAsync(id)).Should().Be("editor");
        var list = await (await o.GetAsync($"/api/documents/{id}/collaborators")).JsonAsync();
        list.GetProperty("total").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task Invite_token_is_stored_only_as_sha256_hash()
    {
        using var o = factory.ClientFor(TestUser.New("owner"));
        var id = await o.CreateDocumentAsync();
        var (inviteId, token) = await o.CreateInviteAsync(id, "viewer");

        token.Should().MatchRegex("^[A-Za-z0-9_-]{43}$");
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var stored = await db.DocumentInvites.AsNoTracking().SingleAsync(i => i.Id == inviteId);
        stored.TokenHash.Should().NotBe(token);
        stored.TokenHash.Should().Be(TokenHasher.Hash(token));
    }

    [Fact]
    public async Task Accepting_invite_grants_role_and_never_downgrades()
    {
        var owner = TestUser.New("owner");
        var guest = TestUser.New("novo");
        var editor = TestUser.New("editor");
        using var o = factory.ClientFor(owner);
        var id = await o.CreateDocumentAsync();
        await o.AddCollaboratorAsync(id, editor.Email, "editor");
        var (_, viewerToken) = await o.CreateInviteAsync(id, "viewer");
        var (_, editorToken) = await o.CreateInviteAsync(id, "editor");

        using var g = factory.ClientFor(guest);
        var preview = await g.GetAsync($"/api/invites/{viewerToken}");
        preview.StatusCode.Should().Be(HttpStatusCode.OK);
        (await preview.JsonAsync()).GetProperty("role").GetString().Should().Be("viewer");

        (await g.PostAsync($"/api/invites/{viewerToken}/accept", null)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await g.RoleOfAsync(id)).Should().Be("viewer");
        (await g.PostAsync($"/api/invites/{editorToken}/accept", null)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await g.RoleOfAsync(id)).Should().Be("editor");
        (await g.PostAsync($"/api/invites/{viewerToken}/accept", null)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await g.RoleOfAsync(id)).Should().Be("editor");

        using var e = factory.ClientFor(editor);
        await e.PostAsync($"/api/invites/{viewerToken}/accept", null);
        (await e.RoleOfAsync(id)).Should().Be("editor");
        await o.PostAsync($"/api/invites/{viewerToken}/accept", null);
        (await o.RoleOfAsync(id)).Should().Be("owner");
    }

    [Fact]
    public async Task Expired_invite_returns_404_on_preview_and_accept()
    {
        using var o = factory.ClientFor(TestUser.New("owner"));
        var id = await o.CreateDocumentAsync();
        var (inviteId, token) = await o.CreateInviteAsync(id, "editor");

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.DocumentInvites.Where(i => i.Id == inviteId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ExpiresAt, DateTime.UtcNow.AddMinutes(-1)));
        }

        using var g = factory.ClientFor(TestUser.New("novo"));
        var preview = await g.GetAsync($"/api/invites/{token}");
        preview.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await preview.JsonAsync()).GetProperty("code").GetString().Should().Be("CONVITE_INVALIDO");
        (await g.PostAsync($"/api/invites/{token}/accept", null)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await g.GetAsync($"/api/documents/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Revoked_and_unknown_invites_return_404()
    {
        using var o = factory.ClientFor(TestUser.New("owner"));
        var id = await o.CreateDocumentAsync();
        var (inviteId, token) = await o.CreateInviteAsync(id, "viewer");
        (await o.DeleteAsync($"/api/documents/{id}/invites/{inviteId}")).StatusCode.Should().Be(HttpStatusCode.NoContent);

        using var g = factory.ClientFor(TestUser.New("novo"));
        (await g.GetAsync($"/api/invites/{token}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await g.PostAsync($"/api/invites/{token}/accept", null)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await g.PostAsync($"/api/invites/{TokenHasher.NewToken()}/accept", null)).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Invite_endpoints_require_authentication()
    {
        using var a = factory.AnonymousClient();
        (await a.GetAsync("/api/invites/qualquer")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await a.PostAsync("/api/invites/qualquer/accept", null)).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}

