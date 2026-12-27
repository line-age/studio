using System.ComponentModel.DataAnnotations;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Studio.Api.Chats;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using HttpResults = Microsoft.AspNetCore.Http.HttpResults;

namespace Studio.Api.Controllers;

public sealed record NewChat(Guid Id);

public sealed record SavedMessages(JsonArray Messages);

public sealed record ChatTitle([Required, StringLength(Chat.LongestTitle), RegularExpression("^[^\0]*$")] string Title);

[ApiController]
[Route("chats")]
[ServiceFilter<AgentIsSetUp>]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class ChatsController([FromServices] ChatLibrary chats) : ControllerBase
{
    [HttpGet]
    public async Task<HttpResults.Ok<ChatList>> List(CancellationToken cancellationToken) =>
        TypedResults.Ok(await chats.List(cancellationToken));

    [HttpPost]
    public async Task<Results<HttpResults.Ok<NewChat>, JsonHttpResult<ErrorBody>>> New(CancellationToken cancellationToken) =>
        (await chats.New(cancellationToken)).Match<Results<HttpResults.Ok<NewChat>, JsonHttpResult<ErrorBody>>>(
            id => TypedResults.Ok(new NewChat(id)), refusal => refusal.Answer());

    [HttpGet("{id:guid}")]
    public async Task<Results<HttpResults.Ok<SavedMessages>, JsonHttpResult<ErrorBody>>> Read(Guid id, CancellationToken cancellationToken) =>
        (await chats.Read(id, cancellationToken)).Match<Results<HttpResults.Ok<SavedMessages>, JsonHttpResult<ErrorBody>>>(
            messages => TypedResults.Ok(new SavedMessages(messages)), refusal => refusal.Answer());

    [HttpPost("{id:guid}/open")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Open(Guid id, CancellationToken cancellationToken) =>
        Answer(await chats.Open(id, cancellationToken));

    [HttpPatch("{id:guid}")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Rename(Guid id, [FromBody] ChatTitle to,
        CancellationToken cancellationToken) =>
        Answer(await chats.Rename(id, to.Title, cancellationToken));

    [HttpDelete("{id:guid}")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Delete(Guid id, CancellationToken cancellationToken) =>
        Answer(await chats.Delete(id, cancellationToken));

    static Results<NoContent, JsonHttpResult<ErrorBody>> Answer(Result<Done, ChatRefusal> done) =>
        done.Match<Results<NoContent, JsonHttpResult<ErrorBody>>>(_ => TypedResults.NoContent(), refusal => refusal.Answer());
}
