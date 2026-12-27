using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Studio.Api.Chats.Data.Migrations;

/// <inheritdoc />
public partial class _20261227131942_CreateUsersAndChats : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "users",
            columns: table => new
            {
                id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                github_id = table.Column<long>(type: "bigint", nullable: false),
                created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_users", x => x.id);
            });

        migrationBuilder.CreateTable(
            name: "chats",
            columns: table => new
            {
                id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                user_id = table.Column<long>(type: "bigint", nullable: false),
                thread_id = table.Column<Guid>(type: "uuid", nullable: false),
                title = table.Column<string>(type: "text", nullable: true),
                created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                last_opened_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                last_asked_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_chats", x => x.id);
                table.CheckConstraint("ck_chats_title", "title is null or (btrim(title) <> '' and char_length(title) <= 120)");
                table.ForeignKey(
                    name: "fk_chats_users_user_id",
                    column: x => x.user_id,
                    principalTable: "users",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_chats_thread_id",
            table: "chats",
            column: "thread_id",
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_chats_user_id_last_opened_at",
            table: "chats",
            columns: new[] { "user_id", "last_opened_at" },
            descending: new[] { false, true });

        migrationBuilder.CreateIndex(
            name: "ix_users_github_id",
            table: "users",
            column: "github_id",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "chats");

        migrationBuilder.DropTable(
            name: "users");
    }
}
