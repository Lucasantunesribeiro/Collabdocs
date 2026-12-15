using CollabDocs.Application.DTOs;
using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using CollabDocs.Domain.Exceptions;
using CollabDocs.Domain.Interfaces;
using MediatR;

namespace CollabDocs.Application.Documents;

public record ListVersionsQuery(Actor Actor, Guid DocumentId) : IRequest<IReadOnlyList<VersionSummaryDto>>;
public record GetVersionQuery(Actor Actor, Guid DocumentId, Guid VersionId) : IRequest<VersionDto>;
public record CreateVersionCommand(Actor Actor, Guid DocumentId, string? Label) : IRequest<VersionSummaryDto>;

internal static class VersionMapping
{
    public static VersionSummaryDto ToSummary(DocumentVersion v) =>
        new(v.Id, v.DocumentId, v.Version, v.Title, v.Label, v.CreatedAt, v.CreatedBy, v.CreatedByName);
}

public class ListVersionsHandler(DocumentAccessService access, IDocumentVersionRepository versions)
    : IRequestHandler<ListVersionsQuery, IReadOnlyList<VersionSummaryDto>>
{
    public async Task<IReadOnlyList<VersionSummaryDto>> Handle(ListVersionsQuery request, CancellationToken ct)
    {
        await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.View, ct);
        var list = await versions.ListAsync(request.DocumentId, IDocumentVersionRepository.MaxPerDocument, ct);
        return list.Select(VersionMapping.ToSummary).ToList();
    }
}

public class GetVersionHandler(DocumentAccessService access, IDocumentVersionRepository versions)
    : IRequestHandler<GetVersionQuery, VersionDto>
{
    public async Task<VersionDto> Handle(GetVersionQuery request, CancellationToken ct)
    {
        await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.View, ct);
        var v = await versions.GetAsync(request.DocumentId, request.VersionId, ct)
                ?? throw new NotFoundException("Versão não encontrada.");
        return new VersionDto(v.Id, v.DocumentId, v.Version, v.Title, v.Label, v.CreatedAt, v.CreatedBy, v.CreatedByName, v.Content);
    }
}

public class CreateVersionHandler(
    DocumentAccessService access, IDocumentVersionRepository versions, IUnitOfWork unitOfWork)
    : IRequestHandler<CreateVersionCommand, VersionSummaryDto>
{
    public async Task<VersionSummaryDto> Handle(CreateVersionCommand request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Edit, ct);

        var label = request.Label?.Trim();
        if (label is { Length: > 100 })
            throw new ValidationException("O rótulo deve ter no máximo 100 caracteres.", "ROTULO_INVALIDO");

        var version = UpdateDocumentHandler.NewVersion(loaded.Document, request.Actor, string.IsNullOrEmpty(label) ? null : label);
        versions.Add(version);
        await unitOfWork.SaveChangesAsync(ct);
        await versions.PruneAsync(request.DocumentId, IDocumentVersionRepository.MaxPerDocument, ct);
        return VersionMapping.ToSummary(version);
    }
}
