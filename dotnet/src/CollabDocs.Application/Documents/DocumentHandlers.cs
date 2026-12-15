using System.Diagnostics;
using System.Text.Json;
using CollabDocs.Application.Content;
using CollabDocs.Application.DTOs;
using CollabDocs.Application.Interfaces;
using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using CollabDocs.Domain.Events;
using CollabDocs.Domain.Exceptions;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Domain.Outbox;
using MediatR;

namespace CollabDocs.Application.Documents;

public record ListDocumentsQuery(Actor Actor, string? Search) : IRequest<DocumentListResult>;
public record GetDocumentQuery(Actor Actor, Guid DocumentId) : IRequest<DocumentDto>;
public record GetPermissionQuery(Actor Actor, Guid DocumentId) : IRequest<PermissionDto>;
public record CreateDocumentCommand(Actor Actor, string? Title, string? Content, string? Visibility, string? IdempotencyKey = null)
    : IRequest<DocumentDto>;
public record UpdateDocumentCommand(
    Actor Actor, Guid DocumentId, string? Title, string? Content, string? YjsState,
    int? ExpectedVersion, bool Snapshot) : IRequest<DocumentDto>;
public record DeleteDocumentCommand(Actor Actor, Guid DocumentId) : IRequest;

public class ListDocumentsHandler(
    IDocumentRepository documents, IDocumentCacheService cache) : IRequestHandler<ListDocumentsQuery, DocumentListResult>
{
    private const int MaxResults = 500;
    private const int MaxSearchLength = 100;

    public async Task<DocumentListResult> Handle(ListDocumentsQuery request, CancellationToken ct)
    {
        var search = request.Search?.Trim();
        if (search is { Length: > MaxSearchLength }) search = search[..MaxSearchLength];
        var hasSearch = !string.IsNullOrEmpty(search);

        if (!hasSearch && await cache.GetDocumentsAsync(request.Actor.Id, ct) is { } cached)
            return new DocumentListResult(cached, cached.Count);

        var rows = await documents.ListForUserAsync(request.Actor.Id, request.Actor.Email, search, MaxResults, ct);
        var list = rows.Select(r => new DocumentSummaryDto(
            r.Id, r.Title, r.Excerpt, r.Visibility.ToString().ToLowerInvariant(), r.Role.ToRoleName(),
            r.OwnerId, r.OwnerName, r.Version, r.CreatedAt, r.UpdatedAt, r.CollaboratorCount)).ToList();

        if (!hasSearch) await cache.SetDocumentsAsync(request.Actor.Id, list, ct);
        return new DocumentListResult(list, list.Count);
    }
}

public class GetDocumentHandler(DocumentAccessService access) : IRequestHandler<GetDocumentQuery, DocumentDto>
{
    public async Task<DocumentDto> Handle(GetDocumentQuery request, CancellationToken ct) =>
        await access.ToDtoAsync(await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.View, ct), ct);
}

public class GetPermissionHandler(DocumentAccessService access) : IRequestHandler<GetPermissionQuery, PermissionDto>
{
    public async Task<PermissionDto> Handle(GetPermissionQuery request, CancellationToken ct)
    {
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.View, ct);
        return new PermissionDto(loaded.Document.Id, loaded.Access.Role!.Value.ToRoleName(), loaded.Document.Title);
    }
}

public class CreateDocumentHandler(
    IDocumentRepository documents,
    IOutboxRepository outbox,
    IUnitOfWork unitOfWork,
    IContentSanitizer sanitizer,
    IAuditService audit,
    IDocumentCacheService cache) : IRequestHandler<CreateDocumentCommand, DocumentDto>
{
    public async Task<DocumentDto> Handle(CreateDocumentCommand request, CancellationToken ct)
    {
        using var activity = Telemetry.Source.StartActivity("CreateDocument");
        var title = ContentRules.ValidateTitle(request.Title);
        var visibility = ParseVisibility(request.Visibility);

        var rawContent = request.Content ?? string.Empty;
        ContentRules.EnsureContentSize(rawContent);
        var content = sanitizer.Sanitize(rawContent);

        var document = Document.Create(request.Actor.Id, title, content, visibility, ContentRules.ToPlainText(content));

        var evt = new DocumentCreatedEvent { DocumentId = document.Id, Title = document.Title, OwnerId = document.OwnerId };
        await outbox.AddAsync(OutboxMessage.Create(evt.EventType, JsonSerializer.Serialize(evt), request.IdempotencyKey), ct);
        await documents.AddAsync(document, ct);
        await unitOfWork.SaveChangesAsync(ct); // documento e outbox na mesma transação

        await audit.LogAsync(document.Id, request.Actor.Id, "created");
        await cache.InvalidateUserAsync(request.Actor.Id, ct);
        activity?.SetTag("document.id", document.Id);

        return new DocumentDto(
            document.Id, document.Title, visibility.ToString().ToLowerInvariant(), "owner", document.OwnerId,
            request.Actor.Name, document.Version, document.CreatedAt, document.UpdatedAt, 0, document.Content, null);
    }

    internal static Visibility ParseVisibility(string? raw) => raw?.Trim().ToLowerInvariant() switch
    {
        null or "" or "private" => Visibility.Private,
        "public" => Visibility.Public,
        _ => throw new ValidationException("A visibilidade deve ser \"private\" ou \"public\".", "VISIBILIDADE_INVALIDA")
    };
}

public class UpdateDocumentHandler(
    DocumentAccessService access,
    IDocumentVersionRepository versions,
    IOutboxRepository outbox,
    IUnitOfWork unitOfWork,
    IContentSanitizer sanitizer,
    IAuditService audit) : IRequestHandler<UpdateDocumentCommand, DocumentDto>
{
    /// <summary>Intervalo mínimo entre versões automáticas.</summary>
    public static readonly TimeSpan AutoVersionInterval = TimeSpan.FromMinutes(10);

    public async Task<DocumentDto> Handle(UpdateDocumentCommand request, CancellationToken ct)
    {
        using var activity = Telemetry.Source.StartActivity("UpdateDocument");
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Edit, ct);
        var doc = loaded.Document;

        if (request.Title is null && request.Content is null && request.YjsState is null && !request.Snapshot)
            throw new ValidationException("Informe ao menos um campo para atualizar.", "NADA_PARA_ATUALIZAR");

        if (request.ExpectedVersion is { } expected && expected != doc.Version)
            throw new ConflictException("O documento foi alterado por outra pessoa. Recarregue e tente de novo.", "CONFLITO_VERSAO");

        var title = request.Title is null ? null : ContentRules.ValidateTitle(request.Title);

        string? content = null;
        if (request.Content is not null)
        {
            ContentRules.EnsureContentSize(request.Content);
            content = sanitizer.Sanitize(request.Content);
        }
        var yjs = request.YjsState is null ? null : ContentRules.DecodeYjsState(request.YjsState);

        // Versão automática guarda o conteúdo ANTERIOR, antes de aplicar a mudança.
        var contentChanged = content is not null && content != doc.Content;
        var snapshotNeeded = request.Snapshot;
        if (!snapshotNeeded && contentChanged && doc.Content.Length > 0)
        {
            var latest = await versions.GetLatestAsync(doc.Id, ct);
            snapshotNeeded = latest is null || DateTime.UtcNow - latest.CreatedAt > AutoVersionInterval;
        }
        if (snapshotNeeded)
            versions.Add(NewVersion(doc, request.Actor, label: null));

        doc.Update(title, content, content is null ? null : ContentRules.ToPlainText(content), yjs);

        var evt = new DocumentUpdatedEvent
        {
            DocumentId = doc.Id, Title = doc.Title, UpdatedBy = request.Actor.Id, Version = doc.Version
        };
        await outbox.AddAsync(OutboxMessage.Create(evt.EventType, JsonSerializer.Serialize(evt)), ct);
        await unitOfWork.SaveChangesAsync(ct);

        if (snapshotNeeded) await versions.PruneAsync(doc.Id, IDocumentVersionRepository.MaxPerDocument, ct);

        await audit.LogAsync(doc.Id, request.Actor.Id, "updated", new { doc.Version, snapshot = snapshotNeeded });
        await access.InvalidateListsAsync(doc.OwnerId, request.Actor.Id, loaded.Collaborators, ct);
        activity?.SetTag("document.id", doc.Id);

        return await access.ToDtoAsync(loaded, ct);
    }

    internal static DocumentVersion NewVersion(Document doc, Actor actor, string? label) => new()
    {
        DocumentId = doc.Id,
        Version = doc.Version,
        Title = doc.Title,
        Content = doc.Content,
        Label = label,
        CreatedAt = DateTime.UtcNow,
        CreatedBy = actor.Id,
        CreatedByName = actor.Name
    };
}

public class DeleteDocumentHandler(
    DocumentAccessService access,
    IDocumentRepository documents,
    IOutboxRepository outbox,
    IAuditService audit) : IRequestHandler<DeleteDocumentCommand>
{
    public async Task Handle(DeleteDocumentCommand request, CancellationToken ct)
    {
        using var activity = Telemetry.Source.StartActivity("DeleteDocument");
        var loaded = await access.RequireAsync(request.DocumentId, request.Actor, DocumentAction.Delete, ct);
        var doc = loaded.Document;

        var evt = new DocumentDeletedEvent
        {
            DocumentId = doc.Id, Title = doc.Title, OwnerId = doc.OwnerId, DeletedBy = request.Actor.Id
        };
        await outbox.AddAsync(OutboxMessage.Create(evt.EventType, JsonSerializer.Serialize(evt)), ct);
        await documents.DeleteAsync(doc.Id, ct); // colaboradores, versões e convites saem em cascata no banco

        await audit.LogAsync(doc.Id, request.Actor.Id, "deleted");
        await access.InvalidateListsAsync(doc.OwnerId, request.Actor.Id, loaded.Collaborators, ct);
    }
}
