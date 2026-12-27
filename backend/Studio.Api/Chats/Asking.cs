using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using Studio.Api.Services;

namespace Studio.Api.Chats;

public sealed class Asking(ChatsDb db, ChatLibrary chats, AgentClient agent, TimeProvider time, IHostApplicationLifetime life)
{
    public async Task<Result<StartAnswer, ChatRefusal>> Ask(Guid thread, JsonElement command, CancellationToken cancellationToken)
    {
        if (await chats.Find(thread, cancellationToken) is not { } before) return Result.Err(ChatRefusal.NotFound);
        if (QuestionIn(command) is not { } question) return Result.Err(ChatRefusal.NotAQuestion);

        var askedAt = time.GetUtcNow();
        var title = Messages.TitleFrom(question);
        await Mark(before.Id, title, askedAt);
        var started = await agent.Start(thread, command.GetRawText(), life.ApplicationStopping);
        if (WasNotTaken(started)) await Unmark(before, title, askedAt);

        if (await IsGone(before.Id))
        {
            await agent.DeleteThread(thread, life.ApplicationStopping);
            return Result.Err(ChatRefusal.NotFound);
        }

        return started.Match<Result<StartAnswer, ChatRefusal>>(
            answer => answer.Status < StatusCodes.Status500InternalServerError ? Result.Ok(answer) : Result.Err(ChatRefusal.AgentDown),
            _ => Result.Err(ChatRefusal.AgentDown));
    }

    Task Mark(long id, string? title, DateTimeOffset askedAt) =>
        db.Chats.Where(chat => chat.Id == id).ExecuteUpdateAsync(set => set
            .SetProperty(chat => chat.Title, chat => chat.Title ?? title)
            .SetProperty(chat => chat.LastAskedAt, askedAt));

    Task Unmark(Chat before, string? title, DateTimeOffset askedAt) =>
        db.Chats.Where(chat => chat.Id == before.Id && chat.LastAskedAt == askedAt).ExecuteUpdateAsync(set => set
            .SetProperty(chat => chat.Title, chat => before.Title == null && chat.Title == title ? null : chat.Title)
            .SetProperty(chat => chat.LastAskedAt, before.LastAskedAt));

    async Task<bool> IsGone(long id) =>
        (await db.Chats.FromSql($"select * from chats where id = {id} for update").AsNoTracking().ToListAsync()).Count == 0;

    static bool WasNotTaken(Result<StartAnswer, AgentFailure> started) => started.Match(
        answer => answer.RunId is null && answer.Status < StatusCodes.Status500InternalServerError,
        failure => failure.Kind == AgentFailureKind.NeverReached);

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
