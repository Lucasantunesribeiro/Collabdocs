using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CollabDocs.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class ModernizacaoDez2026 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Limpeza de dados do esquema antigo, antes das novas restrições.
            // 1) Colaboradores órfãos (sem documento) impediriam a chave estrangeira.
            migrationBuilder.Sql(
                "DELETE FROM \"DocumentCollaborators\" c WHERE NOT EXISTS (SELECT 1 FROM \"Documents\" d WHERE d.\"Id\" = c.\"DocumentId\");");

            // 2) E-mails em caixa mista: normaliza e remove duplicados, mantendo a menor Id.
            migrationBuilder.Sql(
                "UPDATE \"Users\" SET \"Email\" = lower(btrim(\"Email\")) WHERE \"Email\" <> lower(btrim(\"Email\"));");
            migrationBuilder.Sql(
                "DELETE FROM \"DocumentCollaborators\" a USING \"DocumentCollaborators\" b " +
                "WHERE a.\"DocumentId\" = b.\"DocumentId\" " +
                "AND lower(btrim(a.\"UserEmail\")) = lower(btrim(b.\"UserEmail\")) " +
                "AND a.\"Id\" > b.\"Id\";");
            migrationBuilder.Sql(
                "UPDATE \"DocumentCollaborators\" SET \"UserEmail\" = lower(btrim(\"UserEmail\")) WHERE \"UserEmail\" <> lower(btrim(\"UserEmail\"));");

            migrationBuilder.AddColumn<string>(
                name: "PlainText",
                table: "Documents",
                type: "text",
                nullable: false,
                defaultValue: "");

            // 3) Texto simples para trecho e busca: tira marcações HTML e espaços repetidos.
            migrationBuilder.Sql(
                "UPDATE \"Documents\" SET \"PlainText\" = btrim(regexp_replace(regexp_replace(coalesce(\"Content\", ''), '<[^>]*>', ' ', 'g'), '\\s+', ' ', 'g'));");

            migrationBuilder.AddColumn<byte[]>(
                name: "YjsState",
                table: "Documents",
                type: "bytea",
                nullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "UserId",
                table: "DocumentCollaborators",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text",
                oldNullable: true);

            // O esquema inicial criou a coluna como NOT NULL; o snapshot anterior já a dava como
            // anulável. Garantir o estado final e trocar vazio por nulo (convite por e-mail sem conta).
            migrationBuilder.Sql("ALTER TABLE \"DocumentCollaborators\" ALTER COLUMN \"UserId\" DROP NOT NULL;");
            migrationBuilder.Sql("UPDATE \"DocumentCollaborators\" SET \"UserId\" = NULL WHERE \"UserId\" = '';");

            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "DocumentCollaborators",
                type: "character varying(256)",
                maxLength: 256,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "DocumentInvites",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    DocumentId = table.Column<Guid>(type: "uuid", nullable: false),
                    TokenHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    Role = table.Column<string>(type: "text", nullable: false),
                    CreatedBy = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    RevokedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    Uses = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DocumentInvites", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DocumentInvites_Documents_DocumentId",
                        column: x => x.DocumentId,
                        principalTable: "Documents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DocumentVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    DocumentId = table.Column<Guid>(type: "uuid", nullable: false),
                    Version = table.Column<int>(type: "integer", nullable: false),
                    Title = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    Content = table.Column<string>(type: "text", nullable: false),
                    Label = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    CreatedByName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DocumentVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DocumentVersions_Documents_DocumentId",
                        column: x => x.DocumentId,
                        principalTable: "Documents",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email");

            migrationBuilder.CreateIndex(
                name: "IX_DocumentCollaborators_UserEmail",
                table: "DocumentCollaborators",
                column: "UserEmail");

            migrationBuilder.CreateIndex(
                name: "IX_DocumentCollaborators_UserId",
                table: "DocumentCollaborators",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_DocumentInvites_DocumentId",
                table: "DocumentInvites",
                column: "DocumentId");

            migrationBuilder.CreateIndex(
                name: "IX_DocumentInvites_TokenHash",
                table: "DocumentInvites",
                column: "TokenHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DocumentVersions_DocumentId_CreatedAt",
                table: "DocumentVersions",
                columns: new[] { "DocumentId", "CreatedAt" });

            migrationBuilder.AddForeignKey(
                name: "FK_DocumentCollaborators_Documents_DocumentId",
                table: "DocumentCollaborators",
                column: "DocumentId",
                principalTable: "Documents",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DocumentCollaborators_Documents_DocumentId",
                table: "DocumentCollaborators");

            migrationBuilder.DropTable(
                name: "DocumentInvites");

            migrationBuilder.DropTable(
                name: "DocumentVersions");

            migrationBuilder.DropIndex(
                name: "IX_Users_Email",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_DocumentCollaborators_UserEmail",
                table: "DocumentCollaborators");

            migrationBuilder.DropIndex(
                name: "IX_DocumentCollaborators_UserId",
                table: "DocumentCollaborators");

            migrationBuilder.DropColumn(
                name: "PlainText",
                table: "Documents");

            migrationBuilder.DropColumn(
                name: "YjsState",
                table: "Documents");

            migrationBuilder.DropColumn(
                name: "Name",
                table: "DocumentCollaborators");

            migrationBuilder.AlterColumn<string>(
                name: "UserId",
                table: "DocumentCollaborators",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(256)",
                oldMaxLength: 256,
                oldNullable: true);
        }
    }
}
