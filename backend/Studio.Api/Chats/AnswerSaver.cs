using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed class AnswerSaver(ChatsDb db, AgentClient agent, ThreadRestorer threads, TimeProvider time, ILogger<AnswerSaver> log)
{
    public static readonly TimeSpan LongestStart = TimeSpan.FromSeconds(30);

    sealed record Waiting(Guid Chat, Guid Turn, Guid? Run, DateTimeOffset AskedAt);

    public async Task SaveFinished(CancellationToken cancellationToken)
    {
        var waiting = await db.Answers.AsNoTracking().Where(answer => answer.State == AnswerState.Running)
            .OrderBy(answer => answer.Turn!.Position)
            .Select(answer => new Waiting(answer.Turn!.ChatId, answer.TurnId, answer.RunId, answer.Turn.AskedAt))
            .ToListAsync(cancellationToken);
        foreach (var answer in waiting)
            try
            {
                await (answer.Run is { } run ? Follow(answer, run, cancellationToken) : FindRun(answer, cancellationToken));
            }
            catch (Exception failure) when (failure is not OperationCanceledException)
            {
                log.LogError(failure, "the answer to turn {Turn} could not be saved; trying again", answer.Turn);
            }
    }

    async Task Follow(Waiting answer, Guid run, CancellationToken cancellationToken)
    {
        var asked = await agent.Run(answer.Chat, run, cancellationToken);
        if (!asked.IsOk) return;

        var status = asked.Match(found => found, _ => RunStatus.Going);
        if (status == RunStatus.Going) return;

        var read = await agent.Thread(answer.Chat, cancellationToken);
        if (!read.IsOk) return;

        var thread = read.Match(found => found, _ => null);
        if (status != RunStatus.Succeeded && thread is { Busy: false } && !(await agent.Rest(answer.Chat, cancellationToken)).IsOk) return;

        await Save(answer, status, thread, cancellationToken);
    }

    async Task FindRun(Waiting answer, CancellationToken cancellationToken)
    {
        if (time.GetUtcNow() - answer.AskedAt < LongestStart) return;

        var read = await agent.Thread(answer.Chat, cancellationToken);
        if (!read.IsOk || read.Match(found => found, _ => null) is { Busy: true }) return;

        var looked = await agent.RunThatTook(answer.Chat, answer.Turn, cancellationToken);
        if (!looked.IsOk) return;

        var unstarted = db.Answers.Where(a => a.TurnId == answer.Turn && a.State == AnswerState.Running && a.RunId == null);
        if (looked.Match(found => found, _ => null) is { } run)
            await unstarted.ExecuteUpdateAsync(set => set.SetProperty(a => a.RunId, run), cancellationToken);
        else
            await unstarted.ExecuteUpdateAsync(set => set
                .SetProperty(a => a.State, AnswerState.Failed)
                .SetProperty(a => a.FinishedAt, time.GetUtcNow()), cancellationToken);
    }

    async Task Save(Waiting answer, RunStatus status, AgentThread? thread, CancellationToken cancellationToken)
    {
        var reply = thread is null ? null : Messages.ReplyTo(answer.Turn, thread.Messages)?.GetRawText();
        var state = status switch
        {
            RunStatus.Succeeded when reply is not null => AnswerState.Done,
            RunStatus.Stopped => AnswerState.Stopped,
            _ => AnswerState.Failed,
        };

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await db.Database.ExecuteSqlAsync($"select 1 from chat where id = {answer.Chat} for update", cancellationToken);
        var saved = await db.Answers.Where(a => a.TurnId == answer.Turn && a.State == AnswerState.Running)
            .ExecuteUpdateAsync(set => set
                .SetProperty(a => a.State, state)
                .SetProperty(a => a.Reply, reply)
                .SetProperty(a => a.FinishedAt, time.GetUtcNow()), cancellationToken);
        if (saved > 0 && thread?.Cite is { } cite && await threads.HoldsEveryAnswer(thread, answer.Chat, cancellationToken))
            await db.Database.ExecuteSqlAsync(
                $"insert into agent_state (chat_id, cite) values ({answer.Chat}, {cite}::json) on conflict (chat_id) do update set cite = excluded.cite",
                cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }
}
