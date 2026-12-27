using System.Text.Json;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Studio.Api.Chats;
using Studio.Api.Common;

namespace Studio.Api.Controllers;

[ApiController]
[Route("agent/threads/{thread:guid}/commands")]
[ServiceFilter<AgentIsSetUp>]
public sealed class AgentCommandsController : ControllerBase
{
    const int LargestQuestion = 1024 * 1024;

    [HttpPost]
    [RequestSizeLimit(LargestQuestion)]
    public async Task<Results<ContentHttpResult, JsonHttpResult<ErrorBody>>> Ask(Guid thread, [FromBody] JsonElement command,
        [FromServices] Asking asking, [FromServices] ChatAnswers answers, CancellationToken cancellationToken) =>
        (await asking.Ask(thread, command, cancellationToken)).Match<Results<ContentHttpResult, JsonHttpResult<ErrorBody>>>(
            answer => TypedResults.Text(answer.Body, "application/json", statusCode: answer.Status),
            refusal => answers.To(refusal));
}
