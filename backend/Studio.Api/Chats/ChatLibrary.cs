using Microsoft.EntityFrameworkCore;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed record ChatLine(Guid Id, string? Title, DateTimeOffset AskedAt, bool Working);

public sealed record ChatList(IReadOnlyList<ChatLine> Chats, Guid? LastOpen);

public sealed class ChatLibrary(ChatsDb db, AgentClient agent, EarlierChat earlier, AuthenticatedUser user, TimeProvider time)
{
    public async Task<ChatList> List(CancellationToken cancellationToken)
    {
        var person = await Person(cancellationToken);
        await earlier.BringIn(person, user, cancellationToken);

        var mine = await db.Chats.AsNoTracking().Where(chat => chat.PersonId == person.Id).ToListAsync(cancellationToken);
        var asked = mine.Where(chat => chat.LastAskedAt is not null).OrderByDescending(chat => chat.LastAskedAt).ToList();
        var working = await Working(asked, cancellationToken);
        return new ChatList(
            [.. asked.Select(chat => new ChatLine(chat.Id, chat.Title, chat.LastAskedAt!.Value, working.Contains(chat.Id)))],
            mine.MaxBy(chat => chat.OpenedAt)?.Id);
    }

    public async Task<Result<Guid, ChatRefusal>> New(CancellationToken cancellationToken)
    {
        var person = await Person(cancellationToken);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.People.FromSql($"select * from person where id = {person.Id} for update").LoadAsync(cancellationToken);

        var now = time.GetUtcNow();
        var chat = await db.Chats.FirstOrDefaultAsync(c => c.PersonId == person.Id && c.LastAskedAt == null, cancellationToken);
        if (chat is null)
        {
            chat = new Chat { Id = Guid.NewGuid(), PersonId = person.Id, CreatedAt = now, OpenedAt = now };
            db.Chats.Add(chat);
        }

        chat.OpenedAt = now;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var made = await agent.CreateThread(chat.Id, cancellationToken);
        return made.Match<Result<Guid, ChatRefusal>>(_ => Result.Ok(chat.Id), _ => Result.Err(ChatRefusal.AgentDown));
    }

    public async Task<Result<Done, ChatRefusal>> Open(Guid id, CancellationToken cancellationToken)
    {
        if (!await Owns(id, cancellationToken)) return Result.Err(ChatRefusal.NotFound);
        if (!(await MakeReady(id, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        var opened = await Mine(id).ExecuteUpdateAsync(set => set.SetProperty(chat => chat.OpenedAt, time.GetUtcNow()), cancellationToken);
        return opened == 0 ? Result.Err(ChatRefusal.NotFound) : Result.Ok();
    }

    public async Task<Result<Done, ChatRefusal>> Rename(Guid id, string title, CancellationToken cancellationToken)
    {
        var renamed = await Mine(id).ExecuteUpdateAsync(set => set.SetProperty(chat => chat.Title, title.Trim()), cancellationToken);
        return renamed == 0 ? Result.Err(ChatRefusal.NotFound) : Result.Ok();
    }

    public async Task<Result<Done, ChatRefusal>> Delete(Guid id, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (await Locked(id, cancellationToken) is not { } chat) return Result.Err(ChatRefusal.NotFound);

        if (!(await StopAndDelete(id, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        db.Chats.Remove(chat);
        await db.SaveChangesAsync(CancellationToken.None);
        await transaction.CommitAsync(CancellationToken.None);
        return Result.Ok();
    }

    public Task<bool> Owns(Guid id, CancellationToken cancellationToken) => Mine(id).AnyAsync(cancellationToken);

    public Task<Chat?> Find(Guid id, CancellationToken cancellationToken) =>
        Mine(id).AsNoTracking().SingleOrDefaultAsync(cancellationToken);

    async Task<IReadOnlySet<Guid>> Working(List<Chat> asked, CancellationToken cancellationToken)
    {
        if (asked.Count == 0) return new HashSet<Guid>();

        var busy = await agent.BusyAmong(asked.Select(chat => chat.Id), cancellationToken);
        return busy.Match(found => found, _ => new HashSet<Guid>());
    }

    async Task<Result<Done, AgentFailure>> MakeReady(Guid id, CancellationToken cancellationToken)
    {
        var read = await agent.Thread(id, cancellationToken);
        return await read.Match(
            thread => thread?.Status switch
            {
                null => agent.CreateThread(id, cancellationToken),
                "idle" or "busy" => Task.FromResult<Result<Done, AgentFailure>>(Result.Ok()),
                _ => agent.Rest(id, cancellationToken),
            },
            failure => Task.FromResult<Result<Done, AgentFailure>>(Result.Err(failure)));
    }

    async Task<Result<Done, AgentFailure>> StopAndDelete(Guid id, CancellationToken cancellationToken)
    {
        var going = await agent.Going(id, cancellationToken);
        if (!going.IsOk) return Result.Err(going.Match(_ => throw new InvalidOperationException(), failure => failure));

        foreach (var run in going.Match(runs => runs, _ => []))
        {
            var cancelled = await agent.Cancel(id, run, cancellationToken);
            if (!cancelled.IsOk) return cancelled;
        }

        return await agent.DeleteThread(id, cancellationToken);
    }

    async Task<Person> Person(CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlAsync(
            $"insert into person (id, github_id, created_at) values ({Guid.CreateVersion7()}, {user.GithubId}, {time.GetUtcNow()}) on conflict (github_id) do nothing",
            cancellationToken);
        return await db.People.SingleAsync(person => person.GithubId == user.GithubId, cancellationToken);
    }

    IQueryable<Chat> Mine(Guid id) => db.Chats.Where(chat => chat.Id == id && chat.Person!.GithubId == user.GithubId);

    async Task<Chat?> Locked(Guid id, CancellationToken cancellationToken) =>
        await Owns(id, cancellationToken)
            ? await db.Chats.FromSql($"select * from chat where id = {id} for update").SingleOrDefaultAsync(cancellationToken)
            : null;
}
