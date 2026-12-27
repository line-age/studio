using Microsoft.AspNetCore.Http.HttpResults;
using Studio.Api.Chats;
using Studio.Api.Common;

namespace Studio.Api.Controllers;

public static class ChatRefusals
{
    public static JsonHttpResult<ErrorBody> Answer(this ChatRefusal refusal) => refusal switch
    {
        ChatRefusal.NotFound => Say(StatusCodes.Status404NotFound, "no such chat"),
        ChatRefusal.AgentDown => Say(StatusCodes.Status502BadGateway, "the Agent did not answer"),
        ChatRefusal.AlreadyAsked => Say(StatusCodes.Status409Conflict, "this question was already asked"),
        ChatRefusal.NotAQuestion => Say(StatusCodes.Status400BadRequest, "only a question can be sent here"),
    };

    static JsonHttpResult<ErrorBody> Say(int status, string words) =>
        TypedResults.Json(new ErrorBody(words), statusCode: status);
}
