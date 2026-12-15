using System.Text.Json.Serialization;

namespace CollabDocs.API.Http;

// Entrada aceita snake_case (contrato) e camelCase (clientes JS antigos).
// A saída é sempre snake_case, via política global em Program.cs.

public sealed class CreateDocumentRequest
{
    public string? Title { get; set; }
    public string? Content { get; set; }
    public string? Visibility { get; set; }
}

public sealed class UpdateDocumentRequest
{
    public string? Title { get; set; }
    public string? Content { get; set; }
    public bool Snapshot { get; set; }

    [JsonPropertyName("yjs_state")] public string? YjsStateSnake { get; set; }
    [JsonPropertyName("yjsState")] public string? YjsStateCamel { get; set; }
    [JsonPropertyName("expected_version")] public int? ExpectedVersionSnake { get; set; }
    [JsonPropertyName("expectedVersion")] public int? ExpectedVersionCamel { get; set; }

    [JsonIgnore] public string? YjsState => YjsStateSnake ?? YjsStateCamel;
    [JsonIgnore] public int? ExpectedVersion => ExpectedVersionSnake ?? ExpectedVersionCamel;
}

public sealed class CreateVersionRequest
{
    public string? Label { get; set; }
}

public sealed class AddCollaboratorRequest
{
    public string? Email { get; set; }
    public string? Role { get; set; }
}

public sealed class UpdateCollaboratorRequest
{
    public string? Role { get; set; }
}

public sealed class CreateInviteRequest
{
    public string? Role { get; set; }

    [JsonPropertyName("expires_in_hours")] public int? ExpiresInHoursSnake { get; set; }
    [JsonPropertyName("expiresInHours")] public int? ExpiresInHoursCamel { get; set; }

    [JsonIgnore] public int? ExpiresInHours => ExpiresInHoursSnake ?? ExpiresInHoursCamel;
}
