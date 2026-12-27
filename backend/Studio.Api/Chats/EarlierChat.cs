using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed class EarlierChat(ChatsDb db, AgentClient agent)
{
    public async Task BringIn(User user, AuthenticatedUser signedIn, CancellationToken cancellationToken)
    {
        if (await db.Chats.AnyAsync(chat => chat.UserId == user.Id && chat.LastAskedAt != null, cancellationToken)) return;

        var thread = ThreadIdFor(signedIn.Login);
        var read = await agent.Thread(thread, cancellationToken);
        var questions = read.Match(found => found?.Messages ?? [], _ => []).Where(Messages.IsQuestion).ToList();
        if (questions.Count == 0) return;

        var at = read.Match(found => found!.UpdatedAt, _ => throw new InvalidOperationException());
        var title = questions.Select(Messages.TitleFrom).FirstOrDefault(words => words is not null);
        await db.Database.ExecuteSqlAsync(
            $"insert into chats (user_id, thread_id, title, created_at, last_opened_at, last_asked_at) values ({user.Id}, {thread}, {title}, {at}, {at}, {at}) on conflict (thread_id) do nothing",
            cancellationToken);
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
