using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Studio.Api.Auth;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed class Asking(ChatsDb db, AgentClient agent, ThreadRestorer threads, AuthenticatedUser user, TimeProvider time, IHostApplicationLifetime life)
{
    public async Task<Result<StartAnswer, ChatRefusal>> Ask(Guid chat, JsonElement command, CancellationToken cancellationToken)
    {
        if (!await db.Chats.AnyAsync(c => c.Id == chat && c.Person!.GithubId == user.GithubId, cancellationToken))
            return Result.Err(ChatRefusal.NotFound);
        if (QuestionIn(command) is not { } message) return Result.Err(ChatRefusal.NotAQuestion);

        var recorded = await Record(chat, message, cancellationToken);
        if (!recorded.IsOk) return Result.Err(recorded.Match(_ => ChatRefusal.NotFound, refusal => refusal));

        var turn = message.GetProperty("id").GetGuid();
        var started = await agent.Start(chat, command.GetRawText(), life.ApplicationStopping);
        return started.IsOk
            ? await Started(chat, turn, started.Match(answer => answer, _ => throw new InvalidOperationException()))
            : await NotStarted(chat, turn, started.Match(_ => throw new InvalidOperationException(), failure => failure));
    }

    async Task<Result<Done, ChatRefusal>> Record(Guid chat, JsonElement message, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var held = await db.Chats.FromSql($"select * from chat where id = {chat} for update").AsNoTracking().ToListAsync(cancellationToken);
        if (held.Count == 0) return Result.Err(ChatRefusal.NotFound);
        if (!(await threads.MakeWhole(chat, cancellationToken)).IsOk) return Result.Err(ChatRefusal.AgentDown);

        var last = await db.Turns.Where(turn => turn.ChatId == chat).MaxAsync(turn => (int?)turn.Position, cancellationToken);
        db.Turns.Add(Messages.Read(message, chat, (last ?? -1) + 1, time.GetUtcNow(), new Answer { State = AnswerState.Running }));
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException refused) when (refused.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return Result.Err(ChatRefusal.AlreadyAsked);
        }
        catch (DbUpdateException refused) when (refused.InnerException is PostgresException { SqlState: PostgresErrorCodes.CheckViolation })
        {
            return Result.Err(ChatRefusal.NotAQuestion);
        }

        await transaction.CommitAsync(cancellationToken);
        return Result.Ok();
    }

    async Task<Result<StartAnswer, ChatRefusal>> Started(Guid chat, Guid turn, StartAnswer answer)
    {
        if (answer.RunId is not { } run)
        {
            if (answer.Status >= StatusCodes.Status500InternalServerError) return await Unconfirmed(chat);

            await Forget(turn);
            return Result.Ok(answer);
        }

        var kept = await db.Answers.Where(a => a.TurnId == turn && a.State != AnswerState.Done).ExecuteUpdateAsync(set => set
            .SetProperty(a => a.RunId, run)
            .SetProperty(a => a.State, AnswerState.Running)
            .SetProperty(a => a.FinishedAt, (DateTimeOffset?)null));
        return kept > 0 || await db.Chats.AnyAsync(c => c.Id == chat) ? Result.Ok(answer) : await Unconfirmed(chat);
    }

    async Task<Result<StartAnswer, ChatRefusal>> NotStarted(Guid chat, Guid turn, AgentFailure failure)
    {
        if (failure.Kind != AgentFailureKind.NeverReached) return await Unconfirmed(chat);

        await Forget(turn);
        return Result.Err(ChatRefusal.AgentDown);
    }

    async Task<Result<StartAnswer, ChatRefusal>> Unconfirmed(Guid chat)
    {
        if (await db.Chats.AnyAsync(c => c.Id == chat)) return Result.Err(ChatRefusal.AgentDown);

        await agent.DeleteThread(chat, life.ApplicationStopping);
        return Result.Err(ChatRefusal.NotFound);
    }

    Task Forget(Guid turn) => db.Turns.Where(t => t.Id == turn).ExecuteDeleteAsync();

    static JsonElement? QuestionIn(JsonElement command) =>
        command.ValueKind == JsonValueKind.Object
        && command.TryGetProperty("method", out var method) && method.ValueKind == JsonValueKind.String && method.GetString() == "run.start"
        && command.TryGetProperty("params", out var given) && given.ValueKind == JsonValueKind.Object
        && given.TryGetProperty("input", out var input) && input.ValueKind == JsonValueKind.Object
        && input.TryGetProperty("messages", out var messages) && messages.ValueKind == JsonValueKind.Array
        && messages.GetArrayLength() == 1 && Messages.IsQuestion(messages[0]) && !Messages.StartsFresh(messages[0])
            ? messages[0]
            : null;
}
