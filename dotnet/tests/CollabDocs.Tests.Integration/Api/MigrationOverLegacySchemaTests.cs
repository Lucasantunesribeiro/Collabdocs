using CollabDocs.Infrastructure.Data;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;
using Testcontainers.PostgreSql;
using Xunit;

namespace CollabDocs.Tests.Integration.Api;

/// <summary>
/// Reproduz o banco de produção (schema antigo com dados sujos) e aplica a migração
/// ModernizacaoDez2026 por cima. O caso "banco vazio" é coberto pela inicialização da fábrica.
/// </summary>
public class MigrationOverLegacySchemaTests : IAsyncLifetime
{
    private readonly PostgreSqlContainer _pg = new PostgreSqlBuilder("postgres:16-alpine").Build();

    public Task InitializeAsync() => _pg.StartAsync();
    public Task DisposeAsync() => _pg.DisposeAsync().AsTask();

    private AppDbContext NewContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_pg.GetConnectionString()).Options);

    private async Task Exec(string sql)
    {
        await using var conn = new NpgsqlConnection(_pg.GetConnectionString());
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, conn);
        await cmd.ExecuteNonQueryAsync();
    }

    private async Task<T> Scalar<T>(string sql)
    {
        await using var conn = new NpgsqlConnection(_pg.GetConnectionString());
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, conn);
        return (T)(await cmd.ExecuteScalarAsync())!;
    }

    [Fact]
    public async Task Migration_cleans_legacy_data_and_keeps_valid_rows()
    {
        await using (var db = NewContext())
            await db.GetService<IMigrator>().MigrateAsync("20260325000000_FixCollaboratorPrimaryKey");

        var doc = Guid.NewGuid();
        var orphanDoc = Guid.NewGuid();
        await Exec($@"
            INSERT INTO ""Users"" (""Id"",""Email"",""Name"",""Provider"",""CreatedAt"",""UpdatedAt"")
            VALUES ('u-1','  Dono@Teste.COM ','Dono','github',now(),now());
            INSERT INTO ""Documents"" (""Id"",""OwnerId"",""Title"",""Content"",""Visibility"",""Version"",""CreatedAt"",""UpdatedAt"")
            VALUES ('{doc}','u-1','Doc antigo','<p>Olá   <b>mundo</b></p>','private',1,now(),now());
            INSERT INTO ""DocumentCollaborators"" (""DocumentId"",""UserId"",""UserEmail"",""Permission"",""GrantedAt"")
            VALUES ('{doc}','','Ana@Teste.com','editor',now()),
                   ('{doc}','','ana@teste.com','viewer',now()),
                   ('{doc}','u-9','bia@teste.com','viewer',now()),
                   ('{orphanDoc}','','orfao@teste.com','viewer',now());");

        await using (var db = NewContext())
            await db.Database.MigrateAsync();

        (await Scalar<string>(@"SELECT ""Email"" FROM ""Users"" WHERE ""Id""='u-1'")).Should().Be("dono@teste.com");
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentCollaborators"" WHERE ""DocumentId""='" + orphanDoc + "'")).Should().Be(0);
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentCollaborators"" WHERE lower(""UserEmail"")='ana@teste.com'")).Should().Be(1);
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentCollaborators"" WHERE ""UserEmail"" <> lower(""UserEmail"")")).Should().Be(0);
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentCollaborators"" WHERE ""UserId"" = ''")).Should().Be(0);
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentCollaborators"" WHERE ""UserId"" = 'u-9'")).Should().Be(1);
        (await Scalar<string>(@"SELECT ""PlainText"" FROM ""Documents"" WHERE ""Id""='" + doc + "'")).Should().Be("Olá mundo");

        // Novas tabelas existem e o modelo bate com o banco.
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentInvites""")).Should().Be(0);
        (await Scalar<long>(@"SELECT count(*) FROM ""DocumentVersions""")).Should().Be(0);
        await using var verify = NewContext();
        (await verify.Database.GetPendingMigrationsAsync()).Should().BeEmpty();
    }
}
