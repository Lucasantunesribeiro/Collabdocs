using System.Net;
using System.Net.Http.Json;
using CollabDocs.Tests.Integration.Infrastructure;
using FluentAssertions;
using Xunit;

namespace CollabDocs.Tests.Integration.Api;

/// <summary>
/// Matriz do contrato: ação x papel. Editor e leitor entram por convite por e-mail feito
/// ANTES de existirem, então o teste também cobre a ligação no primeiro acesso.
/// </summary>
[Collection(ApiCollection.Name)]
public class AuthorizationMatrixTests(CollabDocsWebFactory factory)
{
    private static readonly string[] Roles = ["owner", "editor", "viewer", "stranger", "anonymous"];

    private static readonly Dictionary<string, int[]> Expected = new()
    {
        ["read"]               = [200, 200, 200, 404, 401],
        ["permission"]         = [200, 200, 200, 404, 401],
        ["edit-content"]       = [200, 200, 403, 404, 401],
        ["rename"]             = [200, 200, 403, 404, 401],
        ["delete"]             = [204, 403, 403, 404, 401],
        ["list-collaborators"] = [200, 200, 200, 404, 401],
        ["add-collaborator"]   = [201, 403, 403, 404, 401],
        ["list-invites"]       = [200, 403, 403, 404, 401],
        ["create-invite"]      = [201, 403, 403, 404, 401],
        ["list-versions"]      = [200, 200, 200, 404, 401],
        ["create-version"]     = [201, 201, 403, 404, 401],
    };

    public static IEnumerable<object[]> Cases() =>
        from action in Expected.Keys
        from role in Roles
        select new object[] { action, role };

    [Theory]
    [MemberData(nameof(Cases))]
    public async Task Action_by_role_follows_contract_matrix(string action, string role)
    {
        var owner = TestUser.New("owner");
        var editor = TestUser.New("editor");
        var viewer = TestUser.New("viewer");
        var stranger = TestUser.New("stranger");

        using var ownerClient = factory.ClientFor(owner);
        var docId = await ownerClient.CreateDocumentAsync();
        (await ownerClient.AddCollaboratorAsync(docId, editor.Email, "editor")).StatusCode.Should().Be(HttpStatusCode.Created);
        (await ownerClient.AddCollaboratorAsync(docId, viewer.Email, "viewer")).StatusCode.Should().Be(HttpStatusCode.Created);

        using var client = role switch
        {
            "owner" => factory.ClientFor(owner),
            "editor" => factory.ClientFor(editor),
            "viewer" => factory.ClientFor(viewer),
            "stranger" => factory.ClientFor(stranger),
            _ => factory.AnonymousClient()
        };

        var response = await Send(client, action, docId);

        var expected = Expected[action][Array.IndexOf(Roles, role)];
        ((int)response.StatusCode).Should().Be(expected, $"ação '{action}' como '{role}'");

        if (expected >= 400)
        {
            var body = await response.JsonAsync();
            body.GetProperty("error").GetString().Should().NotBeNullOrWhiteSpace();
            body.GetProperty("code").GetString().Should().NotBeNullOrWhiteSpace();
        }
    }

    private static Task<HttpResponseMessage> Send(HttpClient c, string action, Guid id) => action switch
    {
        "read" => c.GetAsync($"/api/documents/{id}"),
        "permission" => c.GetAsync($"/api/documents/{id}/permission"),
        "edit-content" => c.PutAsJsonAsync($"/api/documents/{id}", new { content = "<p>novo texto</p>" }),
        "rename" => c.PutAsJsonAsync($"/api/documents/{id}", new { title = "Novo título" }),
        "delete" => c.DeleteAsync($"/api/documents/{id}"),
        "list-collaborators" => c.GetAsync($"/api/documents/{id}/collaborators"),
        "add-collaborator" => c.PostAsJsonAsync($"/api/documents/{id}/collaborators", new { email = $"novo-{Guid.NewGuid():N}@teste.com", role = "viewer" }),
        "list-invites" => c.GetAsync($"/api/documents/{id}/invites"),
        "create-invite" => c.PostAsJsonAsync($"/api/documents/{id}/invites", new { role = "viewer" }),
        "list-versions" => c.GetAsync($"/api/documents/{id}/versions"),
        "create-version" => c.PostAsJsonAsync($"/api/documents/{id}/versions", new { label = "marco" }),
        _ => throw new ArgumentOutOfRangeException(nameof(action), action, null)
    };

    [Fact]
    public async Task List_shows_own_and_shared_documents_but_not_strangers_or_public_ones()
    {
        var owner = TestUser.New("owner");
        var editor = TestUser.New("editor");
        var viewer = TestUser.New("viewer");
        var stranger = TestUser.New("stranger");

        using var o = factory.ClientFor(owner);
        var privateDoc = await o.CreateDocumentAsync("Privado");
        var publicDoc = await o.CreateDocumentAsync("Público", visibility: "public");
        await o.AddCollaboratorAsync(privateDoc, editor.Email, "editor");
        await o.AddCollaboratorAsync(privateDoc, viewer.Email, "viewer");

        async Task<List<Guid>> IdsFor(TestUser u)
        {
            using var c = factory.ClientFor(u);
            var res = await c.GetAsync("/api/documents");
            res.StatusCode.Should().Be(HttpStatusCode.OK);
            var json = await res.JsonAsync();
            return json.GetProperty("documents").EnumerateArray().Select(d => d.GetProperty("id").GetGuid()).ToList();
        }

        (await IdsFor(owner)).Should().BeEquivalentTo([privateDoc, publicDoc]);
        (await IdsFor(editor)).Should().BeEquivalentTo([privateDoc]);
        (await IdsFor(viewer)).Should().BeEquivalentTo([privateDoc]);
        (await IdsFor(stranger)).Should().BeEmpty();

        using var anon = factory.AnonymousClient();
        (await anon.GetAsync("/api/documents")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Public_document_is_readable_by_any_user_as_viewer_but_not_editable()
    {
        using var o = factory.ClientFor(TestUser.New("owner"));
        var id = await o.CreateDocumentAsync("Aberto", visibility: "public");

        using var s = factory.ClientFor(TestUser.New("stranger"));
        (await s.GetAsync($"/api/documents/{id}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await s.RoleOfAsync(id)).Should().Be("viewer");
        (await s.PutAsJsonAsync($"/api/documents/{id}", new { title = "x" })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await s.DeleteAsync($"/api/documents/{id}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Private_document_of_another_user_returns_404_not_403()
    {
        using var o = factory.ClientFor(TestUser.New("owner"));
        var id = await o.CreateDocumentAsync();
        using var s = factory.ClientFor(TestUser.New("stranger"));
        (await s.GetAsync($"/api/documents/{id}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await s.GetAsync($"/api/documents/{Guid.NewGuid()}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
