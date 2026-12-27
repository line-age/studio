using System.Text.Json.Nodes;

namespace Studio.Tests.Harness;

public abstract class ChatTest : StudioTest
{
    protected async Task<Guid> NewChat(Browser? browser = null)
    {
        var made = await (browser ?? Browser).Send(HttpMethod.Post, "/chats");
        await Assert.That(made.StatusCode).IsEqualTo(HttpStatusCode.OK);
        return (await made.Content.ReadFromJsonAsync<JsonObject>())!["id"]!.GetValue<Guid>();
    }

    protected Task<HttpResponseMessage> Send(Guid chat, JsonNode message, Browser? browser = null) =>
        (browser ?? Browser).Send(HttpMethod.Post, $"/agent/threads/{chat}/commands", content: JsonContent.Create(Command(message)));

    protected async Task<Guid> Ask(Guid chat, string words = "Who owns this?", Browser? browser = null)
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

    protected async Task<JsonArray> Saved(Guid chat) =>
        (await (await Browser.Get($"/chats/{chat}")).Content.ReadFromJsonAsync<JsonObject>())!["messages"]!.AsArray();

    protected async Task<string?> StateOf(Guid turn) =>
        await TestDatabase.Ask<string>(Database, $"select state from answer where turn_id = '{turn}'");

    protected async Task Becomes(Guid turn, string state)
    {
        var until = DateTime.UtcNow.AddSeconds(20);
        while (DateTime.UtcNow < until && await StateOf(turn) != state) await Task.Delay(100);
        await Assert.That(await StateOf(turn)).IsEqualTo(state);
    }

    protected async Task<Browser> AnotherPerson()
    {
        (GitHub.Id, GitHub.Login) = (777, "okafor-test");
        var other = new Browser(Studio);
        await other.SignIn();
        return other;
    }
}
