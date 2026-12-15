using CollabDocs.Domain.Entities;
using CollabDocs.Domain.Enums;
using FluentAssertions;
using Xunit;

namespace CollabDocs.Tests.Unit.Domain;

/// <summary>Matriz de papéis do contrato: dono, editor, leitor, estranho em documento privado e público.</summary>
public class DocumentAccessTests
{
    private const string Owner = "owner-1";

    private static Document Doc(Visibility v = Visibility.Private) =>
        Document.Create(Owner, "Título", "<p>x</p>", v);

    private static DocumentCollaborator Collab(Guid docId, Permission p, string? userId, string email) =>
        new() { DocumentId = docId, Permission = p, UserId = userId, UserEmail = email };

    [Theory]
    [InlineData(DocumentAction.View, true)]
    [InlineData(DocumentAction.Edit, true)]
    [InlineData(DocumentAction.Delete, true)]
    [InlineData(DocumentAction.Manage, true)]
    public void Owner_can_do_everything(DocumentAction action, bool expected)
    {
        var doc = Doc();
        doc.GetAccess(Owner, "o@x.com", []).Allows(action).Should().Be(expected);
    }

    [Theory]
    [InlineData(DocumentAction.View, true)]
    [InlineData(DocumentAction.Edit, true)]
    [InlineData(DocumentAction.Delete, false)]
    [InlineData(DocumentAction.Manage, false)]
    public void Editor_cannot_delete_or_manage(DocumentAction action, bool expected)
    {
        var doc = Doc();
        var c = Collab(doc.Id, Permission.Editor, "ed-1", "ed@x.com");
        doc.GetAccess("ed-1", "ed@x.com", [c]).Allows(action).Should().Be(expected);
    }

    [Theory]
    [InlineData(DocumentAction.View, true)]
    [InlineData(DocumentAction.Edit, false)]
    [InlineData(DocumentAction.Delete, false)]
    [InlineData(DocumentAction.Manage, false)]
    public void Viewer_only_reads(DocumentAction action, bool expected)
    {
        var doc = Doc();
        var c = Collab(doc.Id, Permission.Viewer, "v-1", "v@x.com");
        doc.GetAccess("v-1", "v@x.com", [c]).Allows(action).Should().Be(expected);
    }

    [Theory]
    [InlineData(DocumentAction.View)]
    [InlineData(DocumentAction.Edit)]
    [InlineData(DocumentAction.Delete)]
    [InlineData(DocumentAction.Manage)]
    public void Stranger_has_no_access_to_private_document(DocumentAction action)
    {
        var access = Doc().GetAccess("nobody", "n@x.com", []);
        access.HasAccess.Should().BeFalse();
        access.Allows(action).Should().BeFalse();
    }

    [Fact]
    public void Public_document_is_readable_as_viewer_by_any_logged_user()
    {
        var access = Doc(Visibility.Public).GetAccess("nobody", "n@x.com", []);
        access.Role.Should().Be(Permission.Viewer);
        access.ViaPublicOnly.Should().BeTrue();
        access.Allows(DocumentAction.Edit).Should().BeFalse();
    }

    [Fact]
    public void Collaborator_invited_by_email_matches_before_user_id_is_linked()
    {
        var doc = Doc();
        var c = Collab(doc.Id, Permission.Editor, null, "Ana@Exemplo.com");
        doc.CanEdit("ana-id", "  ana@exemplo.COM ", [c]).Should().BeTrue();
    }

    [Fact]
    public void Highest_role_wins_when_user_and_email_rows_both_match()
    {
        var doc = Doc();
        var a = Collab(doc.Id, Permission.Viewer, "u-1", "a@x.com");
        var b = Collab(doc.Id, Permission.Editor, null, "a@x.com");
        doc.GetAccess("u-1", "a@x.com", [a, b]).Role.Should().Be(Permission.Editor);
    }

    [Fact]
    public void Legacy_owner_permission_on_collaborator_row_counts_as_editor()
    {
        var doc = Doc();
        var c = Collab(doc.Id, Permission.Owner, "u-1", "a@x.com");
        var access = doc.GetAccess("u-1", "a@x.com", [c]);
        access.Role.Should().Be(Permission.Editor);
        access.Allows(DocumentAction.Delete).Should().BeFalse();
    }
}
