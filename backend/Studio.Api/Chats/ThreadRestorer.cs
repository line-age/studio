using Microsoft.EntityFrameworkCore;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed class ThreadRestorer(ChatsDb db, AgentClient agent, TimeProvider time)
{
    public async Task<Result<Done, AgentFailure>> MakeWhole(Guid lockedChat, CancellationToken cancellationToken)
    {
        var read = await agent.Thread(lockedChat, cancellationToken);
        if (!read.IsOk) return Result.Err(read.Match(_ => throw new InvalidOperationException(), failure => failure));

        var thread = read.Match(found => found, _ => null);
        return await NeedsRebuilding(lockedChat, thread, cancellationToken)
            ? await Rebuild(lockedChat, thread, cancellationToken)
            : Result.Ok();
    }

    public Task<List<Turn>> Turns(Guid chat, CancellationToken cancellationToken) =>
        db.Turns.AsNoTracking().Where(turn => turn.ChatId == chat).OrderBy(turn => turn.Position)
            .Include(turn => turn.Items).Include(turn => turn.Tags).ThenInclude(tag => tag.Names)
            .Include(turn => turn.Press).Include(turn => turn.Answer)
            .AsSplitQuery().ToListAsync(cancellationToken);

    public async Task<bool> HoldsEveryAnswer(AgentThread thread, Guid chat, CancellationToken cancellationToken)
    {
        var answered = await db.Answers.Where(answer => answer.Turn!.ChatId == chat && answer.State == AnswerState.Done)
            .Select(answer => answer.TurnId).ToListAsync(cancellationToken);
        return answered.All(turn => Messages.ReplyTo(turn, thread.Messages) is not null);
    }

    async Task<bool> NeedsRebuilding(Guid chat, AgentThread? thread, CancellationToken cancellationToken)
    {
        if (thread is { Busy: true } || await IsJustAsked(chat, cancellationToken)) return false;
        if (thread is null) return true;

        return !await AwaitsSaving(chat, cancellationToken) && !await HoldsEveryAnswer(thread, chat, cancellationToken);
    }

    Task<bool> IsJustAsked(Guid chat, CancellationToken cancellationToken)
    {
        var justAsked = time.GetUtcNow() - AnswerSaver.LongestStart;
        return db.Answers.AnyAsync(answer => answer.Turn!.ChatId == chat && answer.State == AnswerState.Running
            && answer.RunId == null && answer.Turn.AskedAt > justAsked, cancellationToken);
    }

    Task<bool> AwaitsSaving(Guid chat, CancellationToken cancellationToken) =>
        db.Answers.AnyAsync(answer => answer.Turn!.ChatId == chat && answer.State == AnswerState.Running && answer.RunId != null,
            cancellationToken);

    async Task<Result<Done, AgentFailure>> Rebuild(Guid chat, AgentThread? thread, CancellationToken cancellationToken)
    {
        var turns = await Turns(chat, cancellationToken);
        if (turns.Count == 0) return await agent.CreateThread(chat, cancellationToken);

        if (thread is not null)
        {
            var deleted = await agent.DeleteThread(chat, cancellationToken);
            if (!deleted.IsOk) return deleted;
        }

        var cite = await db.AgentStates.Where(state => state.ChatId == chat).Select(state => state.Cite)
            .SingleOrDefaultAsync(cancellationToken);
        var created = await agent.CreateThread(chat, Messages.Write(turns), cite, cancellationToken);
        if (!created.IsOk) return created;

        var read = await agent.Thread(chat, cancellationToken);
        return read.Match<Result<Done, AgentFailure>>(
            found => found is not null && Holds(found, turns)
                ? Result.Ok()
                : Result.Err(new AgentFailure(AgentFailureKind.Unknown, "the Agent did not take the chat back")),
            failure => Result.Err(failure));
    }

    static bool Holds(AgentThread thread, IEnumerable<Turn> turns) =>
        turns.Where(turn => turn.Answer.Reply is not null).All(turn => Messages.ReplyTo(turn.Id, thread.Messages) is not null);
}
