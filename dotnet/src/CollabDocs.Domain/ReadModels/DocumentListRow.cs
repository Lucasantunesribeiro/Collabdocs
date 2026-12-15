using CollabDocs.Domain.Enums;

namespace CollabDocs.Domain.ReadModels;

public record DocumentListRow(
    Guid Id,
    string Title,
    string Excerpt,
    Visibility Visibility,
    string OwnerId,
    string? OwnerName,
    int Version,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    int CollaboratorCount,
    Permission Role);
