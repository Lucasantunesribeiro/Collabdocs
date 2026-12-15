using System.Net.Http.Json;
using System.Text.Json;
using CollabDocs.Tests.Integration.Infrastructure;

namespace CollabDocs.Tests.Integration;

public static class ApiHelpers
{
    public static async Task<JsonElement> JsonAsync(this HttpResponseMessage response)
    {
        var text = await response.Content.ReadAsStringAsync();
        return string.IsNullOrWhiteSpace(text) ? default : JsonDocument.Parse(text).RootElement.Clone();
    }

    public static async Task<Guid> CreateDocumentAsync(
        this HttpClient client, string title = "Doc de teste", string content = "<p>inicial</p>", string visibility = "private")
    {
        var res = await client.PostAsJsonAsync("/api/documents", new { title, content, visibility });
        res.EnsureSuccessStatusCode();
        return (await res.JsonAsync()).GetProperty("document").GetProperty("id").GetGuid();
    }

    public static Task<HttpResponseMessage> AddCollaboratorAsync(this HttpClient owner, Guid docId, string email, string role) =>
        owner.PostAsJsonAsync($"/api/documents/{docId}/collaborators", new { email, role });

    public static async Task<(Guid Id, string Token)> CreateInviteAsync(this HttpClient owner, Guid docId, string role, int? hours = null)
    {
        var res = await owner.PostAsJsonAsync($"/api/documents/{docId}/invites", new { role, expires_in_hours = hours });
        res.EnsureSuccessStatusCode();
        var invite = (await res.JsonAsync()).GetProperty("invite");
        return (invite.GetProperty("id").GetGuid(), invite.GetProperty("token").GetString()!);
    }

    public static async Task<string> RoleOfAsync(this HttpClient client, Guid docId)
    {
        var res = await client.GetAsync($"/api/documents/{docId}/permission");
        res.EnsureSuccessStatusCode();
        return (await res.JsonAsync()).GetProperty("role").GetString()!;
    }
}
