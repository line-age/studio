using Npgsql;

namespace Studio.Tests;

public sealed class SchemaTests : ChatTest
{
    const string User = "insert into users (github_id, created_at) values (1, now());";
    const string Chat = User + "insert into chats (user_id, thread_id, created_at, last_opened_at) values (1, '00000000-0000-0000-0000-00000000000a', now(), now());";

    [Test]
    [Arguments(User + "insert into users (github_id, created_at) values (1, now())", "ix_users_github_id")]
    [Arguments("insert into chats (user_id, thread_id, created_at, last_opened_at) values (1, '00000000-0000-0000-0000-00000000000a', now(), now())", "fk_chats_users_user_id")]
    [Arguments(Chat + "insert into chats (user_id, thread_id, created_at, last_opened_at) values (1, '00000000-0000-0000-0000-00000000000a', now(), now())", "ix_chats_thread_id")]
    [Arguments(Chat + "update chats set title = '  '", "ck_chats_title")]
    [Arguments(Chat + "update chats set title = repeat('a', 121)", "ck_chats_title")]
    public async Task The_database_itself_refuses_what_cannot_be(string sql, string rule)
    {
        var refused = await Assert.That(() => TestDatabase.Run(Database, sql)).Throws<PostgresException>();

        await Assert.That(refused!.ConstraintName).IsEqualTo(rule);
    }
}
