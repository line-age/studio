using Npgsql;

namespace Studio.Tests;

public sealed class SchemaTests : ChatTest
{
    const string Person = "insert into person (id, github_id, created_at) values ('00000000-0000-0000-0000-000000000001', 1, now());";
    const string Chat = Person + "insert into chat (id, person_id, created_at, opened_at) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', now(), now());";
    const string Turn = Chat + "insert into turn (id, chat_id, position, words, asked_at) values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-00000000000a', 0, 'Who?', now());";

    [Test]
    [Arguments(Person + "insert into person (id, github_id, created_at) values ('00000000-0000-0000-0000-000000000002', 1, now())", "ix_person_github_id")]
    [Arguments(Chat + "update chat set title = '  '", "ck_chat_title")]
    [Arguments(Turn + "insert into turn (id, chat_id, position, words, asked_at) values ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-00000000000a', 0, 'And?', now())", "ix_turn_chat_id_position")]
    [Arguments(Turn + "insert into answer (turn_id, state, finished_at) values ('00000000-0000-0000-0000-0000000000f1', 'lost', now())", "ck_answer_state")]
    [Arguments(Turn + "insert into answer (turn_id, state, finished_at) values ('00000000-0000-0000-0000-0000000000f1', 'done', now())", "ck_answer_done_has_reply")]
    [Arguments(Turn + "insert into answer (turn_id, state, finished_at) values ('00000000-0000-0000-0000-0000000000f1', 'running', now())", "ck_answer_finished_unless_running")]
    [Arguments(Turn + "insert into turn_item (turn_id, position, kind) values ('00000000-0000-0000-0000-0000000000f1', 0, 'map')", "ck_turn_item_kind")]
    [Arguments(Turn + "insert into turn_tag (turn_id, position, kind, starts_at, ends_at) values ('00000000-0000-0000-0000-0000000000f1', 0, 'section', 3, 3)", "ck_turn_tag_place")]
    [Arguments(Turn + "insert into turn_tag (turn_id, position, kind, starts_at, ends_at) values ('00000000-0000-0000-0000-0000000000f1', 0, 'section', 0, 3); insert into turn_tag_item (turn_id, tag_position, item_position) values ('00000000-0000-0000-0000-0000000000f1', 0, 7)", "fk_turn_tag_item_turn_item_turn_id_item_position")]
    public async Task The_database_itself_refuses_what_cannot_be(string sql, string rule)
    {
        var refused = await Assert.That(() => TestDatabase.Run(Database, sql)).Throws<PostgresException>();

        await Assert.That(refused!.ConstraintName).IsEqualTo(rule);
    }
}
