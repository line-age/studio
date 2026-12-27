using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed record ChatLine(Guid Id, string? Title, string? FirstWords, DateTimeOffset AskedAt, bool Working);

public sealed record ChatList(IReadOnlyList<ChatLine> Chats, Guid? LastOpen);

public sealed class ChatLibrary(ChatsDb db, AgentClient agent, ThreadRestorer threads, EarlierChat earlier, AuthenticatedUser user, TimeProvider time)
{
    const int FirstWordsKept = 200;

    public async Task<ChatList> List(CancellationToken cancellationToken)
    {
        var person = await Person(cancellationToken);
        await earlier.BringIn(person, user, cancellationToken);

        var mine = db.Chats.AsNoTracking().Where(chat => chat.PersonId == person.Id);
        var lines = await mine
            .Where(chat => chat.Turns.Any())
            .Select(chat => new ChatLine(
                chat.Id,
                chat.Title,
                chat.Turns.Where(turn => turn.Press == null).OrderBy(turn => turn.Position)
                    .Select(turn => turn.Words.Substring(0, FirstWordsKept)).FirstOrDefault(),
                chat.Turns.OrderByDescending(turn => turn.Position).Select(turn => turn.AskedAt).First(),
                chat.Turns.Any(turn => turn.Answer.State == AnswerState.Running)))
            .ToListAsync(cancellationToken);
        var lastOpen = await mine.OrderByDescending(chat => chat.OpenedAt).Select(chat => (Guid?)chat.Id)
            .FirstOrDefaultAsync(cancellationToken);
        return new ChatList([.. lines.OrderByDescending(line => line.AskedAt)], lastOpen);
    }

    public async Task<Result<Guid, ChatRefusal>> New(CancellationToken cancellationToken)
    {
        var person = await Person(cancellationToken);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.People.FromSql($"select * from person where id = {person.Id} for update").LoadAsync(cancellationToken);

        var chat = await db.Chats.FirstOrDefaultAsync(c => c.PersonId == person.Id && !c.Turns.Any(), cancellationToken);
        if (chat is null)
        {
            var now = time.GetUtcNow();
            chat = new Chat { Id = Guid.NewGuid(), PersonId = person.Id, CreatedAt = now, OpenedAt = now };
            db.Chats.Add(chat);
        }

        chat.OpenedAt = time.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var made = await agent.CreateThread(chat.Id, cancellationToken);
        return made.Match<Result<Guid, ChatRefusal>>(_ => Result.Ok(chat.Id), _ => Result.Err(ChatRefusal.AgentDown));
    }

    public async Task<Result<Done, ChatRefusal>> Open(Guid id, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (await Locked(id, cancellationToken) is not { } chat) return Result.Err(ChatRefusal.NotFound);

        if (!(await threads.MakeWhole(id, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        chat.OpenedAt = time.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Ok();
    }

    public async Task<Result<JsonArray, ChatRefusal>> Read(Guid id, CancellationToken cancellationToken)
    {
        if (!await Owns(id, cancellationToken)) return Result.Err(ChatRefusal.NotFound);
        return Result.Ok(Messages.Write(await threads.Turns(id, cancellationToken)));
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

        var going = await db.Answers.AsNoTracking()
            .Where(answer => answer.Turn!.ChatId == id && answer.State == AnswerState.Running && answer.RunId != null)
            .Select(answer => answer.RunId!.Value).ToListAsync(cancellationToken);
        foreach (var run in going)
            if (!(await agent.Cancel(id, run, cancellationToken)).IsOk)
                return Result.Err(ChatRefusal.AgentDown);

        if (!(await agent.DeleteThread(id, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        db.Chats.Remove(chat);
        await db.SaveChangesAsync(CancellationToken.None);
        await transaction.CommitAsync(CancellationToken.None);
        return Result.Ok();
    }

    public Task<bool> Owns(Guid id, CancellationToken cancellationToken) => Mine(id).AnyAsync(cancellationToken);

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
