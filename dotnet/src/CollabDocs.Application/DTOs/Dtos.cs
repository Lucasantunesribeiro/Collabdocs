namespace CollabDocs.Application.DTOs;

// A serialização JSON em snake_case é configurada globalmente na API (contrato, seção 3).

public record DocumentSummaryDto(
    Guid Id, string Title, string Excerpt, string Visibility, string Role, string OwnerId,
    string? OwnerName, int Version, DateTime CreatedAt, DateTime UpdatedAt, int CollaboratorCount);

public record DocumentDto(
    Guid Id, string Title, string Visibility, string Role, string OwnerId, string? OwnerName,
    int Version, DateTime CreatedAt, DateTime UpdatedAt, int CollaboratorCount,
    string Content, string? YjsState);

public record PermissionDto(Guid DocumentId, string Role, string Title);

public record VersionSummaryDto(
    Guid Id, Guid DocumentId, int Version, string Title, string? Label,
    DateTime CreatedAt, string CreatedBy, string CreatedByName);

public record VersionDto(
    Guid Id, Guid DocumentId, int Version, string Title, string? Label,
    DateTime CreatedAt, string CreatedBy, string CreatedByName, string Content);

public record CollaboratorDto(
    Guid Id, Guid DocumentId, string? UserId, string Email, string? Name, string Role, DateTime CreatedAt);

public record InviteCreatedDto(Guid Id, string Token, string Role, DateTime ExpiresAt);

public record InviteListItemDto(Guid Id, string Role, DateTime ExpiresAt, DateTime CreatedAt, int Uses);

public record InvitePreviewDto(Guid DocumentId, string DocumentTitle, string Role, string? OwnerName, DateTime ExpiresAt);

public record InviteAcceptedDto(Guid DocumentId, string Role);

public record DocumentListResult(IReadOnlyList<DocumentSummaryDto> Documents, int Count);

public record CollaboratorListResult(IReadOnlyList<CollaboratorDto> Collaborators, int Total);
