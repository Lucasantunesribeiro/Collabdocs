namespace CollabDocs.Domain.Enums;

public static class PermissionExtensions
{
    public static string ToRoleName(this Permission permission) => permission switch
    {
        Permission.Owner => "owner",
        Permission.Editor => "editor",
        _ => "viewer"
    };

    public static bool TryParseRole(string? raw, out Permission permission)
    {
        switch (raw?.Trim().ToLowerInvariant())
        {
            case "editor": permission = Permission.Editor; return true;
            case "viewer": permission = Permission.Viewer; return true;
            default: permission = Permission.Viewer; return false;
        }
    }
}
