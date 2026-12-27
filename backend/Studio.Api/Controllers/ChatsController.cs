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
public sealed class ChatsController([FromServices] ChatLibrary chats, [FromServices] ChatAnswers answers) : ControllerBase
{
    [HttpGet]
    public async Task<HttpResults.Ok<ChatList>> List(CancellationToken cancellationToken) =>
        TypedResults.Ok(await chats.List(cancellationToken));

    [HttpPost]
    public async Task<Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>>> New(CancellationToken cancellationToken) =>
        answers.To(await chats.New(cancellationToken));

    [HttpPost("{id:long}/open")]
    public async Task<Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>>> Open(long id, CancellationToken cancellationToken) =>
        answers.To(await chats.Open(id, cancellationToken));

    [HttpPost("{id:long}/stop")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Stop(long id, CancellationToken cancellationToken) =>
        answers.To(await chats.Stop(id, cancellationToken));

    [HttpPatch("{id:long}")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Rename(long id, [FromBody] ChatTitle to,
        CancellationToken cancellationToken) =>
        answers.To(await chats.Rename(id, to.Title, cancellationToken));

    [HttpDelete("{id:long}")]
    public async Task<Results<NoContent, JsonHttpResult<ErrorBody>>> Delete(long id, CancellationToken cancellationToken) =>
        answers.To(await chats.Delete(id, cancellationToken));
}
