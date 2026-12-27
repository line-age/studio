using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed class EarlierChat(ChatsDb db, AgentClient agent, TimeProvider time)
{
    public async Task BringIn(Person person, AuthenticatedUser user, CancellationToken cancellationToken)
    {
        if (person.EarlierChatSettledAt is not null) return;

        var id = ThreadIdFor(user.Login);
        var read = await agent.Thread(id, cancellationToken);
        if (!read.IsOk) return;

        var thread = read.Match(found => found, _ => null);
        if (thread is { Busy: true }) return;

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync($"select 1 from person where id = {person.Id} for update", cancellationToken);
        await db.Entry(person).ReloadAsync(cancellationToken);
        if (person.EarlierChatSettledAt is not null) return;

        if (thread is not null && thread.Messages.Any(Messages.IsQuestion) && !await db.Chats.AnyAsync(c => c.Id == id, cancellationToken))
            db.Chats.Add(ChatFrom(thread, id, person));

        person.EarlierChatSettledAt = time.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    static Chat ChatFrom(AgentThread thread, Guid id, Person person) => new()
    {
        Id = id,
        PersonId = person.Id,
        CreatedAt = thread.UpdatedAt,
        OpenedAt = thread.UpdatedAt,
        AgentState = thread.Cite is { } cite ? new AgentState { Cite = cite } : null,
        Turns = [.. thread.Messages.Where(Messages.IsQuestion).Select((message, position) =>
            Messages.Read(message, id, position, thread.UpdatedAt, AnswerIn(thread, message.GetProperty("id").GetGuid())))],
    };

    static Answer AnswerIn(AgentThread thread, Guid turn)
    {
        var reply = Messages.ReplyTo(turn, thread.Messages);
        return new Answer
        {
            State = reply is null ? AnswerState.Stopped : AnswerState.Done,
            Reply = reply?.GetRawText(),
            FinishedAt = thread.UpdatedAt,
        };
    }

    public static Guid ThreadIdFor(string login)
    {
        var key = $"studio-agent-chat:{login.ToLowerInvariant()}";
        var hex = string.Concat(new uint[] { 1, 2, 3, 4 }.Select(seed => Hash(key, seed).ToString("x8", CultureInfo.InvariantCulture)));
        return Guid.Parse($"{hex[..8]}-{hex[8..12]}-4{hex[13..16]}-a{hex[17..20]}-{hex[20..32]}");
    }

    static uint Hash(string text, uint seed) =>
        text.Aggregate(0x811c9dc5 ^ seed, (hash, letter) => unchecked((hash ^ letter) * 0x01000193));
}
