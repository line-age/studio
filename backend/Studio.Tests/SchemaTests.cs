using Npgsql;

namespace Studio.Tests;

public sealed class SchemaTests : ChatTest
{
    const string Person = "insert into person (id, github_id, created_at) values ('00000000-0000-0000-0000-000000000001', 1, now());";
    const string Chat = Person + "insert into chat (id, person_id, created_at, opened_at) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', now(), now());";

    [Test]
    [Arguments(Person + "insert into person (id, github_id, created_at) values ('00000000-0000-0000-0000-000000000002', 1, now())", "ix_person_github_id")]
    [Arguments("insert into chat (id, person_id, created_at, opened_at) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', now(), now())", "fk_chat_person_person_id")]
    [Arguments(Chat + "update chat set title = '  '", "ck_chat_title")]
    [Arguments(Chat + "update chat set title = repeat('a', 121)", "ck_chat_title")]
    public async Task The_database_itself_refuses_what_cannot_be(string sql, string rule)
    {
        var refused = await Assert.That(() => TestDatabase.Run(Database, sql)).Throws<PostgresException>();

        await Assert.That(refused!.ConstraintName).IsEqualTo(rule);
    }
}
