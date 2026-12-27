using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed record ChatLine(long Id, Guid ThreadId, string? Title, DateTimeOffset AskedAt, bool Working);

public sealed record ChatList(IReadOnlyList<ChatLine> Chats, long? LastOpen);

public sealed record OpenedChat(long Id, Guid ThreadId);

public sealed class ChatLibrary(ChatsDb db, AgentClient agent, EarlierChat earlier, AuthenticatedUser signedIn, TimeProvider time)
{
    public async Task<ChatList> List(CancellationToken cancellationToken)
    {
        var user = await Owner(cancellationToken);
        await earlier.BringIn(user, signedIn, cancellationToken);

        var mine = await db.Chats.AsNoTracking().Where(chat => chat.UserId == user.Id).ToListAsync(cancellationToken);
        var asked = mine.Where(chat => chat.LastAskedAt is not null).OrderByDescending(chat => chat.LastAskedAt).ToList();
        var working = await Working(asked, cancellationToken);
        return new ChatList(
            [.. asked.Select(chat => new ChatLine(chat.Id, chat.ThreadId, chat.Title, chat.LastAskedAt!.Value, working.Contains(chat.ThreadId)))],
            mine.MaxBy(chat => chat.LastOpenedAt)?.Id);
    }

    public async Task<Result<OpenedChat, ChatRefusal>> New(CancellationToken cancellationToken)
    {
        var user = await Owner(cancellationToken);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.Users.FromSql($"select * from users where id = {user.Id} for update").LoadAsync(cancellationToken);

        var empty = await db.Chats.AsNoTracking()
            .FirstOrDefaultAsync(chat => chat.UserId == user.Id && chat.LastAskedAt == null, cancellationToken);
        if (empty is not null)
        {
            await transaction.CommitAsync(cancellationToken);
            return await Open(empty.Id, cancellationToken);
        }

        var made = await agent.NewThread(cancellationToken);
        return await made.Match(
            thread => Keep(user, thread, transaction),
            _ => Task.FromResult<Result<OpenedChat, ChatRefusal>>(Result.Err(ChatRefusal.AgentDown)));
    }

    async Task<Result<OpenedChat, ChatRefusal>> Keep(User user, Guid thread, IDbContextTransaction transaction)
    {
        var now = time.GetUtcNow();
        var chat = new Chat
        {
            UserId = user.Id,
            ThreadId = thread,
            CreatedAt = now,
            LastOpenedAt = now,
        };
        db.Chats.Add(chat);
        await db.SaveChangesAsync(CancellationToken.None);
        await transaction.CommitAsync(CancellationToken.None);
        return Result.Ok(new OpenedChat(chat.Id, chat.ThreadId));
    }

    public async Task<Result<OpenedChat, ChatRefusal>> Open(long id, CancellationToken cancellationToken)
    {
        if (await Mine(id).AsNoTracking().SingleOrDefaultAsync(cancellationToken) is not { } chat) return Result.Err(ChatRefusal.NotFound);
        if (!(await MakeReady(chat.ThreadId, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        var opened = await Mine(id).ExecuteUpdateAsync(set => set.SetProperty(c => c.LastOpenedAt, time.GetUtcNow()), cancellationToken);
        return opened == 0 ? Result.Err(ChatRefusal.NotFound) : Result.Ok(new OpenedChat(id, chat.ThreadId));
    }

    public async Task<Result<Done, ChatRefusal>> Rename(long id, string title, CancellationToken cancellationToken)
    {
        var renamed = await Mine(id).ExecuteUpdateAsync(set => set.SetProperty(chat => chat.Title, title.Trim()), cancellationToken);
        return renamed == 0 ? Result.Err(ChatRefusal.NotFound) : Result.Ok();
    }

    public async Task<Result<Done, ChatRefusal>> Stop(long id, CancellationToken cancellationToken)
    {
        if (await Mine(id).AsNoTracking().SingleOrDefaultAsync(cancellationToken) is not { } chat) return Result.Err(ChatRefusal.NotFound);

        var stopped = await StopAnswers(chat.ThreadId, cancellationToken);
        return stopped.IsOk ? Result.Ok() : Result.Err(ChatRefusal.AgentDown);
    }

    public async Task<Result<Done, ChatRefusal>> Delete(long id, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (await Locked(id, cancellationToken) is not { } chat) return Result.Err(ChatRefusal.NotFound);

        if (!(await StopAndDelete(chat.ThreadId, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        db.Chats.Remove(chat);
        await db.SaveChangesAsync(CancellationToken.None);
        await transaction.CommitAsync(CancellationToken.None);
        return Result.Ok();
    }

    public Task<Chat?> Find(Guid thread, CancellationToken cancellationToken) =>
        Mine().AsNoTracking().SingleOrDefaultAsync(chat => chat.ThreadId == thread, cancellationToken);

    async Task<IReadOnlySet<Guid>> Working(List<Chat> asked, CancellationToken cancellationToken)
    {
        if (asked.Count == 0) return new HashSet<Guid>();

        var busy = await agent.BusyAmong(asked.Select(chat => chat.ThreadId), cancellationToken);
        return busy.Match(found => found, _ => new HashSet<Guid>());
    }

    async Task<Result<Done, AgentFailure>> MakeReady(Guid thread, CancellationToken cancellationToken)
    {
        var read = await agent.Thread(thread, cancellationToken);
        return await read.Match(
            found => found?.Status switch
            {
                null => agent.RemakeThread(thread, cancellationToken),
                "idle" or "busy" => Task.FromResult<Result<Done, AgentFailure>>(Result.Ok()),
                _ => agent.Rest(thread, cancellationToken),
            },
            failure => Task.FromResult<Result<Done, AgentFailure>>(Result.Err(failure)));
    }

    async Task<Result<Done, AgentFailure>> StopAndDelete(Guid thread, CancellationToken cancellationToken)
    {
        var stopped = await StopAnswers(thread, cancellationToken);
        return stopped.IsOk ? await agent.DeleteThread(thread, cancellationToken) : stopped;
    }

    async Task<Result<Done, AgentFailure>> StopAnswers(Guid thread, CancellationToken cancellationToken)
    {
        var going = await agent.Going(thread, cancellationToken);
        return await going.Match(
            runs => CancelAll(thread, runs, cancellationToken),
            failure => Task.FromResult<Result<Done, AgentFailure>>(Result.Err(failure)));
    }

    async Task<Result<Done, AgentFailure>> CancelAll(Guid thread, IReadOnlyList<Guid> runs, CancellationToken cancellationToken)
    {
        foreach (var run in runs)
        {
            var cancelled = await agent.Cancel(thread, run, cancellationToken);
            if (!cancelled.IsOk) return cancelled;
        }

        return Result.Ok();
    }

    async Task<User> Owner(CancellationToken cancellationToken)
    {
        if (await Known(cancellationToken) is { } user) return user;

        await db.Database.ExecuteSqlAsync(
            $"insert into users (github_id, created_at) values ({signedIn.GithubId}, {time.GetUtcNow()}) on conflict (github_id) do nothing",
            cancellationToken);
        return (await Known(cancellationToken))!;
    }

    Task<User?> Known(CancellationToken cancellationToken) =>
        db.Users.SingleOrDefaultAsync(user => user.GithubId == signedIn.GithubId, cancellationToken);

    IQueryable<Chat> Mine() => db.Chats.Where(chat => chat.User!.GithubId == signedIn.GithubId);

    IQueryable<Chat> Mine(long id) => Mine().Where(chat => chat.Id == id);

    async Task<Chat?> Locked(long id, CancellationToken cancellationToken) =>
        await Mine(id).AnyAsync(cancellationToken)
            ? await db.Chats.FromSql($"select * from chats where id = {id} for update").SingleOrDefaultAsync(cancellationToken)
            : null;
}
