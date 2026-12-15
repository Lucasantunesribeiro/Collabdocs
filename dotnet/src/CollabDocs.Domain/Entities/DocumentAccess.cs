using CollabDocs.Domain.Enums;

namespace CollabDocs.Domain.Entities;

/// <summary>
/// Resultado do cálculo de papel. Único lugar com a matriz de autorização do contrato.
/// <c>Role == null</c> significa "sem acesso" (documento privado, o chamador responde 404).
/// </summary>
public readonly record struct DocumentAccess(Permission? Role, bool ViaPublicOnly = false)
{
    public bool HasAccess => Role is not null;

    public bool Allows(DocumentAction action) => action switch
    {
        DocumentAction.View => Role is not null,
        DocumentAction.Edit => Role is Permission.Owner or Permission.Editor,
        DocumentAction.Delete => Role is Permission.Owner,
        DocumentAction.Manage => Role is Permission.Owner,
        _ => false
    };
}
