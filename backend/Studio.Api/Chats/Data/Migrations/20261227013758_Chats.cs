using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Studio.Api.Chats.Data.Migrations;

/// <inheritdoc />
public partial class _20261227013758_Chats : Migration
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
                created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                earlier_chat_settled_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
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
                opened_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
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

        migrationBuilder.CreateTable(
            name: "agent_state",
            columns: table => new
            {
                chat_id = table.Column<Guid>(type: "uuid", nullable: false),
                cite = table.Column<string>(type: "json", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_agent_state", x => x.chat_id);
                table.ForeignKey(
                    name: "fk_agent_state_chat_chat_id",
                    column: x => x.chat_id,
                    principalTable: "chat",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "turn",
            columns: table => new
            {
                id = table.Column<Guid>(type: "uuid", nullable: false),
                chat_id = table.Column<Guid>(type: "uuid", nullable: false),
                position = table.Column<int>(type: "integer", nullable: false),
                words = table.Column<string>(type: "text", nullable: false),
                network = table.Column<string>(type: "text", nullable: true),
                screen = table.Column<string>(type: "json", nullable: true),
                asked_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_turn", x => x.id);
                table.CheckConstraint("ck_turn_position", "position >= 0");
                table.ForeignKey(
                    name: "fk_turn_chat_chat_id",
                    column: x => x.chat_id,
                    principalTable: "chat",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "answer",
            columns: table => new
            {
                turn_id = table.Column<Guid>(type: "uuid", nullable: false),
                state = table.Column<string>(type: "text", nullable: false),
                run_id = table.Column<Guid>(type: "uuid", nullable: true),
                reply = table.Column<string>(type: "json", nullable: true),
                finished_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_answer", x => x.turn_id);
                table.CheckConstraint("ck_answer_done_has_reply", "state <> 'done' or reply is not null");
                table.CheckConstraint("ck_answer_finished_unless_running", "(state = 'running') = (finished_at is null)");
                table.CheckConstraint("ck_answer_state", "state in ('running', 'done', 'stopped', 'failed')");
                table.ForeignKey(
                    name: "fk_answer_turn_turn_id",
                    column: x => x.turn_id,
                    principalTable: "turn",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "press",
            columns: table => new
            {
                turn_id = table.Column<Guid>(type: "uuid", nullable: false),
                action = table.Column<string>(type: "text", nullable: false),
                finding = table.Column<string>(type: "text", nullable: true),
                target = table.Column<string>(type: "text", nullable: true),
                card_id = table.Column<string>(type: "text", nullable: true),
                outcome = table.Column<string>(type: "text", nullable: true),
                detail = table.Column<string>(type: "text", nullable: true),
                section_id = table.Column<string>(type: "text", nullable: true),
                attribute = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_press", x => x.turn_id);
                table.CheckConstraint("ck_press_action", "action in ('propose', 'search', 'outcome', 'fresh_start', 'way')");
                table.CheckConstraint("ck_press_outcome", "outcome is null or outcome in ('done', 'declined', 'failed', 'out_of_date', 'dismissed', 'undone')");
                table.ForeignKey(
                    name: "fk_press_turns_turn_id",
                    column: x => x.turn_id,
                    principalTable: "turn",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "turn_item",
            columns: table => new
            {
                turn_id = table.Column<Guid>(type: "uuid", nullable: false),
                position = table.Column<int>(type: "integer", nullable: false),
                kind = table.Column<string>(type: "text", nullable: false),
                store_id = table.Column<string>(type: "text", nullable: true),
                section_id = table.Column<string>(type: "text", nullable: true),
                pipeline_id = table.Column<string>(type: "text", nullable: true),
                attribute = table.Column<string>(type: "text", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_turn_item", x => new { x.turn_id, x.position });
                table.CheckConstraint("ck_turn_item_kind", "kind in ('pipeline', 'section', 'claim', 'citation', 'link')");
                table.CheckConstraint("ck_turn_item_position", "position >= 0");
                table.ForeignKey(
                    name: "fk_turn_item_turns_turn_id",
                    column: x => x.turn_id,
                    principalTable: "turn",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "turn_tag",
            columns: table => new
            {
                turn_id = table.Column<Guid>(type: "uuid", nullable: false),
                position = table.Column<int>(type: "integer", nullable: false),
                kind = table.Column<string>(type: "text", nullable: false),
                starts_at = table.Column<int>(type: "integer", nullable: false),
                ends_at = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_turn_tag", x => new { x.turn_id, x.position });
                table.CheckConstraint("ck_turn_tag_kind", "kind in ('section', 'sections', 'pipeline')");
                table.CheckConstraint("ck_turn_tag_place", "starts_at >= 0 and ends_at > starts_at");
                table.CheckConstraint("ck_turn_tag_position", "position >= 0");
                table.ForeignKey(
                    name: "fk_turn_tag_turns_turn_id",
                    column: x => x.turn_id,
                    principalTable: "turn",
                    principalColumn: "id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "turn_tag_item",
            columns: table => new
            {
                turn_id = table.Column<Guid>(type: "uuid", nullable: false),
                tag_position = table.Column<int>(type: "integer", nullable: false),
                item_position = table.Column<int>(type: "integer", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("pk_turn_tag_item", x => new { x.turn_id, x.tag_position, x.item_position });
                table.ForeignKey(
                    name: "fk_turn_tag_item_turn_item_turn_id_item_position",
                    columns: x => new { x.turn_id, x.item_position },
                    principalTable: "turn_item",
                    principalColumns: new[] { "turn_id", "position" },
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "fk_turn_tag_item_turn_tag_turn_id_tag_position",
                    columns: x => new { x.turn_id, x.tag_position },
                    principalTable: "turn_tag",
                    principalColumns: new[] { "turn_id", "position" },
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "ix_answer_running",
            table: "answer",
            column: "state",
            filter: "state = 'running'");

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

        migrationBuilder.CreateIndex(
            name: "ix_turn_chat_id_position",
            table: "turn",
            columns: new[] { "chat_id", "position" },
            unique: true);

        migrationBuilder.CreateIndex(
            name: "ix_turn_tag_item_turn_id_item_position",
            table: "turn_tag_item",
            columns: new[] { "turn_id", "item_position" });
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "agent_state");

        migrationBuilder.DropTable(
            name: "answer");

        migrationBuilder.DropTable(
            name: "press");

        migrationBuilder.DropTable(
            name: "turn_tag_item");

        migrationBuilder.DropTable(
            name: "turn_item");

        migrationBuilder.DropTable(
            name: "turn_tag");

        migrationBuilder.DropTable(
            name: "turn");

        migrationBuilder.DropTable(
            name: "chat");

        migrationBuilder.DropTable(
            name: "person");
    }
}
