using CollabDocs.API.Auth;
using CollabDocs.API.Http;
using CollabDocs.Application.Collaboration;
using CollabDocs.Application.Demo;
using CollabDocs.Application.Documents;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CollabDocs.API.Controllers;

[ApiController]
[Authorize]
public class DocumentsController(IMediator mediator) : ControllerBase
{
    [HttpGet("/api/documents")]
    public async Task<IActionResult> List([FromQuery] string? search, CancellationToken ct)
    {
        var result = await mediator.Send(new ListDocumentsQuery(User.ToActor(), search), ct);
        return Ok(new { documents = result.Documents, count = result.Count });
    }

    [HttpPost("/api/documents")]
    public async Task<IActionResult> Create([FromBody] CreateDocumentRequest body, CancellationToken ct)
    {
        var key = Request.Headers["Idempotency-Key"].FirstOrDefault();
        var doc = await mediator.Send(
            new CreateDocumentCommand(User.ToActor(), body.Title, body.Content, body.Visibility, key), ct);
        return Created($"/api/documents/{doc.Id}", new { document = doc });
    }

    [HttpGet("/api/documents/{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct) =>
        Ok(new { document = await mediator.Send(new GetDocumentQuery(User.ToActor(), id), ct) });

    [HttpPut("/api/documents/{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateDocumentRequest body, CancellationToken ct)
    {
        var doc = await mediator.Send(new UpdateDocumentCommand(
            User.ToActor(), id, body.Title, body.Content, body.YjsState, body.ExpectedVersion, body.Snapshot), ct);
        return Ok(new { document = doc });
    }

    [HttpDelete("/api/documents/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await mediator.Send(new DeleteDocumentCommand(User.ToActor(), id), ct);
        return NoContent();
    }

    [HttpGet("/api/documents/{id:guid}/permission")]
    public async Task<IActionResult> Permission(Guid id, CancellationToken ct)
    {
        var p = await mediator.Send(new GetPermissionQuery(User.ToActor(), id), ct);
        return Ok(new { document_id = p.DocumentId, role = p.Role, title = p.Title });
    }

    // ── Versões ─────────────────────────────────────────────────────────────
    [HttpGet("/api/documents/{id:guid}/versions")]
    public async Task<IActionResult> Versions(Guid id, CancellationToken ct) =>
        Ok(new { versions = await mediator.Send(new ListVersionsQuery(User.ToActor(), id), ct) });

    [HttpGet("/api/documents/{id:guid}/versions/{versionId:guid}")]
    public async Task<IActionResult> Version(Guid id, Guid versionId, CancellationToken ct) =>
        Ok(new { version = await mediator.Send(new GetVersionQuery(User.ToActor(), id, versionId), ct) });

    [HttpPost("/api/documents/{id:guid}/versions")]
    public async Task<IActionResult> CreateVersion(Guid id, [FromBody] CreateVersionRequest? body, CancellationToken ct)
    {
        var v = await mediator.Send(new CreateVersionCommand(User.ToActor(), id, body?.Label), ct);
        return Created($"/api/documents/{id}/versions/{v.Id}", new { version = v });
    }

    // ── Colaboradores ───────────────────────────────────────────────────────
    [HttpGet("/api/documents/{id:guid}/collaborators")]
    public async Task<IActionResult> Collaborators(Guid id, CancellationToken ct)
    {
        var r = await mediator.Send(new ListCollaboratorsQuery(User.ToActor(), id), ct);
        return Ok(new { collaborators = r.Collaborators, total = r.Total });
    }

    [HttpPost("/api/documents/{id:guid}/collaborators")]
    public async Task<IActionResult> AddCollaborator(Guid id, [FromBody] AddCollaboratorRequest body, CancellationToken ct)
    {
        var c = await mediator.Send(new AddCollaboratorCommand(User.ToActor(), id, body.Email, body.Role), ct);
        return Created($"/api/documents/{id}/collaborators/{c.Id}", new { collaborator = c });
    }

    [HttpPatch("/api/documents/{id:guid}/collaborators/{collaboratorId:guid}")]
    public async Task<IActionResult> UpdateCollaborator(
        Guid id, Guid collaboratorId, [FromBody] UpdateCollaboratorRequest body, CancellationToken ct) =>
        Ok(new { collaborator = await mediator.Send(new UpdateCollaboratorCommand(User.ToActor(), id, collaboratorId, body.Role), ct) });

    [HttpDelete("/api/documents/{id:guid}/collaborators/{collaboratorId:guid}")]
    public async Task<IActionResult> RemoveCollaborator(Guid id, Guid collaboratorId, CancellationToken ct)
    {
        await mediator.Send(new RemoveCollaboratorCommand(User.ToActor(), id, collaboratorId), ct);
        return NoContent();
    }

    // ── Convites ────────────────────────────────────────────────────────────
    [HttpPost("/api/documents/{id:guid}/invites")]
    public async Task<IActionResult> CreateInvite(Guid id, [FromBody] CreateInviteRequest body, CancellationToken ct)
    {
        var invite = await mediator.Send(new CreateInviteCommand(User.ToActor(), id, body.Role, body.ExpiresInHours), ct);
        return Created($"/api/documents/{id}/invites/{invite.Id}", new { invite });
    }

    [HttpGet("/api/documents/{id:guid}/invites")]
    public async Task<IActionResult> Invites(Guid id, CancellationToken ct) =>
        Ok(new { invites = await mediator.Send(new ListInvitesQuery(User.ToActor(), id), ct) });

    [HttpDelete("/api/documents/{id:guid}/invites/{inviteId:guid}")]
    public async Task<IActionResult> RevokeInvite(Guid id, Guid inviteId, CancellationToken ct)
    {
        await mediator.Send(new RevokeInviteCommand(User.ToActor(), id, inviteId), ct);
        return NoContent();
    }

    [HttpGet("/api/invites/{token}")]
    public async Task<IActionResult> PreviewInvite(string token, CancellationToken ct)
    {
        var p = await mediator.Send(new PreviewInviteQuery(User.ToActor(), token), ct);
        return Ok(new { document_id = p.DocumentId, document_title = p.DocumentTitle, role = p.Role, owner_name = p.OwnerName, expires_at = p.ExpiresAt });
    }

    [HttpPost("/api/invites/{token}/accept")]
    public async Task<IActionResult> AcceptInvite(string token, CancellationToken ct)
    {
        var r = await mediator.Send(new AcceptInviteCommand(User.ToActor(), token), ct);
        return Ok(new { document_id = r.DocumentId, role = r.Role });
    }

    // ── Visitantes ──────────────────────────────────────────────────────────
    [HttpPost("/api/demo/seed")]
    public async Task<IActionResult> Seed(CancellationToken ct) =>
        Ok(new { created = await mediator.Send(new SeedDemoCommand(User.ToActor()), ct) });
}
