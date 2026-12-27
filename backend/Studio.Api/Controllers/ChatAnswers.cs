using Microsoft.AspNetCore.Http.HttpResults;
using Studio.Api.Chats;
using Studio.Api.Common;
using HttpResults = Microsoft.AspNetCore.Http.HttpResults;

namespace Studio.Api.Controllers;

public sealed class ChatAnswers
{
    public Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>> To(Result<OpenedChat, ChatRefusal> opened) =>
        opened.Match<Results<HttpResults.Ok<OpenedChat>, JsonHttpResult<ErrorBody>>>(
            chat => TypedResults.Ok(chat), refusal => To(refusal));

    public Results<NoContent, JsonHttpResult<ErrorBody>> To(Result<Done, ChatRefusal> done) =>
        done.Match<Results<NoContent, JsonHttpResult<ErrorBody>>>(_ => TypedResults.NoContent(), refusal => To(refusal));

    public JsonHttpResult<ErrorBody> To(ChatRefusal refusal) => refusal switch
    {
        ChatRefusal.NotFound => Say(StatusCodes.Status404NotFound, "no such chat"),
        ChatRefusal.AgentDown => Say(StatusCodes.Status502BadGateway, "the Agent did not answer"),
        ChatRefusal.NotAQuestion => Say(StatusCodes.Status400BadRequest, "only a question can be sent here"),
    };

    static JsonHttpResult<ErrorBody> Say(int status, string words) =>
        TypedResults.Json(new ErrorBody(words), statusCode: status);
}
