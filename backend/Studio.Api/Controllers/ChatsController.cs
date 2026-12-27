using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Studio.Api.Chats;
using Studio.Api.Chats.Data;
using Studio.Api.Common;
using HttpResults = Microsoft.AspNetCore.Http.HttpResults;

namespace Studio.Api.Controllers;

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
    public async Task<Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>>> New(CancellationToken cancellationToken) =>
        Answer(await chats.New(cancellationToken));

    [HttpPost("{id:long}/open")]
    public async Task<Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>>> Open(long id, CancellationToken cancellationToken) =>
        Answer(await chats.Open(id, cancellationToken));

    [HttpPatch("{id:long}")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Rename(long id, [FromBody] ChatTitle to,
        CancellationToken cancellationToken) =>
        Answer(await chats.Rename(id, to.Title, cancellationToken));

    [HttpDelete("{id:long}")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Delete(long id, CancellationToken cancellationToken) =>
        Answer(await chats.Delete(id, cancellationToken));

    static Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>> Answer(Result<OpenedChat, ChatRefusal> opened) =>
        opened.Match<Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>>>(
            chat => TypedResults.Ok(chat), refusal => refusal.Answer());

    static Results<NoContent, JsonHttpResult<ErrorBody>> Answer(Result<Done, ChatRefusal> done) =>
        done.Match<Results<NoContent, JsonHttpResult<ErrorBody>>>(_ => TypedResults.NoContent(), refusal => refusal.Answer());
}
