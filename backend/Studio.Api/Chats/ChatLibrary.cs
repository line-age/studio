using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed record ChatLine(Guid Id, string? Title, string? FirstWords, DateTimeOffset AskedAt, bool Working);

public sealed record ChatList(IReadOnlyList<ChatLine> Chats, Guid? LastOpen);

public sealed class ChatLibrary(ChatsDb db, AgentClient agent, EarlierChat earlier, AuthenticatedUser user, TimeProvider time)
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

        var read = await agent.Thread(id, cancellationToken);
        if (!read.IsOk) return Result.Err(ChatRefusal.AgentDown);

        var thread = read.Match(found => found, _ => null);
        if (await NeedsRebuilding(id, thread, cancellationToken))
        {
            var rebuilt = await Rebuild(id, thread, cancellationToken);
            if (!rebuilt.IsOk) return Result.Err(ChatRefusal.AgentDown);
        }

        chat.OpenedAt = time.GetUtcNow();
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Result.Ok();
    }

    public async Task<Result<JsonArray, ChatRefusal>> Read(Guid id, CancellationToken cancellationToken)
    {
        if (!await Owns(id, cancellationToken)) return Result.Err(ChatRefusal.NotFound);
        return Result.Ok(Messages.Write(await Turns(id, cancellationToken)));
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

    Task<List<Turn>> Turns(Guid id, CancellationToken cancellationToken) =>
        db.Turns.AsNoTracking().Where(turn => turn.ChatId == id).OrderBy(turn => turn.Position)
            .Include(turn => turn.Items).Include(turn => turn.Tags).ThenInclude(tag => tag.Names).Include(turn => turn.Press).Include(turn => turn.Answer)
            .AsSplitQuery().ToListAsync(cancellationToken);

    async Task<bool> NeedsRebuilding(Guid id, AgentThread? thread, CancellationToken cancellationToken)
    {
        if (thread is { Busy: true }) return false;

        var justAsked = time.GetUtcNow() - AnswerSaver.LongestStart;
        if (await db.Answers.AnyAsync(answer => answer.Turn!.ChatId == id && answer.State == AnswerState.Running
                && answer.RunId == null && answer.Turn.AskedAt > justAsked, cancellationToken)) return false;
        if (thread is null) return true;

        var answered = await db.Answers.Where(answer => answer.Turn!.ChatId == id && answer.State == AnswerState.Done)
            .Select(answer => answer.TurnId).ToListAsync(cancellationToken);
        return answered.Any(turn => Messages.ReplyTo(turn, thread.Messages) is null);
    }

    async Task<Result<Done, AgentFailure>> Rebuild(Guid id, AgentThread? thread, CancellationToken cancellationToken)
    {
        var turns = await Turns(id, cancellationToken);
        if (turns.Count == 0) return await agent.CreateThread(id, cancellationToken);

        if (thread is not null)
        {
            var deleted = await agent.DeleteThread(id, cancellationToken);
            if (!deleted.IsOk) return deleted;
        }

        var cite = await db.AgentStates.Where(state => state.ChatId == id).Select(state => state.Cite)
            .SingleOrDefaultAsync(cancellationToken);
        var created = await agent.CreateThread(id, Messages.Write(turns), cite, cancellationToken);
        if (!created.IsOk) return created;

        var read = await agent.Thread(id, cancellationToken);
        return read.Match<Result<Done, AgentFailure>>(
            found => found is not null && Holds(found, turns)
                ? Result.Ok()
                : Result.Err(new AgentFailure(AgentFailureKind.Unknown, "the Agent did not take the chat back")),
            failure => Result.Err(failure));
    }

    static bool Holds(AgentThread thread, IEnumerable<Turn> turns) =>
        turns.Where(turn => turn.Answer.Reply is not null).All(turn => Messages.ReplyTo(turn.Id, thread.Messages) is not null);
}
