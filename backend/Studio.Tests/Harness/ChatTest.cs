using System.Text.Json.Nodes;

namespace Studio.Tests.Harness;

public sealed record MadeChat(long Id, Guid Thread);

public abstract class ChatTest : StudioTest
{
    protected async Task<MadeChat> NewChat(Browser? browser = null)
    {
        var made = await (browser ?? Browser).Send(HttpMethod.Post, "/chats");
        await Assert.That(made.StatusCode).IsEqualTo(HttpStatusCode.OK);
        var chat = (await made.Content.ReadFromJsonAsync<JsonObject>())!;
        return new MadeChat(chat["id"]!.GetValue<long>(), chat["threadId"]!.GetValue<Guid>());
    }

    protected Task<HttpResponseMessage> Send(MadeChat chat, JsonNode message, Browser? browser = null) =>
        (browser ?? Browser).Send(HttpMethod.Post, $"/agent/threads/{chat.Thread}/commands", content: JsonContent.Create(Command(message)));

    protected async Task<Guid> Ask(MadeChat chat, string words = "Who owns this?", Browser? browser = null)
    {
        var turn = Guid.NewGuid();
        var asked = await Send(chat, Question(turn, words), browser);
        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.OK);
        return turn;
    }

    protected static JsonObject Command(JsonNode message, string method = "run.start") => new()
    {
        ["id"] = 1,
        ["method"] = method,
        ["params"] = new JsonObject
        {
            ["assistant_id"] = "agent",
            ["input"] = new JsonObject { ["messages"] = new JsonArray(message) },
        },
    };

    protected static JsonObject Question(Guid turn, string words, JsonObject? question = null, JsonObject? map = null)
    {
        var asked = question ?? new JsonObject { ["about"] = new JsonArray() };
        asked["words"] = words;
        var extra = new JsonObject { ["question"] = asked };
        if (map is not null) extra["map_view"] = map;
        return new JsonObject { ["type"] = "human", ["id"] = turn.ToString(), ["content"] = words, ["additional_kwargs"] = extra };
    }

    protected async Task<JsonObject> List(Browser? browser = null) =>
        (await (await (browser ?? Browser).Get("/chats")).Content.ReadFromJsonAsync<JsonObject>())!;

    protected Task<HttpResponseMessage> Open(MadeChat chat) => Browser.Send(HttpMethod.Post, $"/chats/{chat.Id}/open");

    protected Task<string?> TitleOf(MadeChat chat) => TestDatabase.Ask<string>(Database, $"select title from chats where id = {chat.Id}");

    protected async Task<Browser> AnotherPerson()
    {
        (GitHub.Id, GitHub.Login) = (777, "okafor-test");
        var other = new Browser(Studio);
        await other.SignIn();
        return other;
    }
}
