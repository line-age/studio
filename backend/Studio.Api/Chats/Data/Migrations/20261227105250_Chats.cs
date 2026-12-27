using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Studio.Api.Chats.Data.Migrations;

/// <inheritdoc />
public partial class _20261227105250_Chats : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "person",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                github_id = table.Column<long>(type: "bigint", nullable: false),
                created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_person", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "chat",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                person_id = table.Column<Guid>(type: "uuid", nullable: false),
                title = table.Column<string>(type: "text", nullable: true),
                created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                opened_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                last_asked_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_chat", x => x.id);
                table.CheckConstraint("ck_chat_title", "title is null or (btrim(title) <> '' and char_length(title) <= 120)");
                table.ForeignKey(
                    name: "fk_chat_person_person_id",
                    column: x => x.person_id,
                    principalTable: "person",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_chat_person_id_opened_at",
            table: "chat",
            columns: new[] { "person_id", "opened_at" },
            descending: new[] { false, true });

        migrationBuilder.CreateIndex(
            name: "ix_person_github_id",
            table: "person",
            column: "github_id",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "chat");

        migrationBuilder.DropTable(
            name: "person");
    }
}
