using System.Text.Json;
using System.Text.Json.Nodes;

namespace Studio.Tests;

public sealed class ChatsTests : ChatTest
{
    [Before(Test)]
    public async Task SignIn() => await Browser.SignIn();

    [Test]
    public async Task A_person_with_no_chats_gets_an_empty_list()
    {
        var list = await List();

        await Assert.That(list["chats"]!.AsArray()).IsEmpty();
        await Assert.That(list["lastOpen"]).IsNull();
    }

    [Test]
    public async Task New_chat_twice_gives_the_same_empty_chat_which_the_list_leaves_out()
    {
        var made = await Task.WhenAll(NewChat(), NewChat(), NewChat());

        await Assert.That(made.Distinct().Count()).IsEqualTo(1);
        await Assert.That(Agent.Has(made[0])).IsTrue();
        var list = await List();
        await Assert.That(list["chats"]!.AsArray()).IsEmpty();
        await Assert.That(list["lastOpen"]!.GetValue<Guid>()).IsEqualTo(made[0]);
    }

    [Test]
    public async Task The_list_names_a_chat_by_its_first_question_and_puts_the_last_asked_first()
    {
        var first = await NewChat();
        await Ask(first, "Who owns the north line?");
        var second = await NewChat();
        var done = await Ask(second, "When was it built?");
        await Ask(first, "And its diameter?");
        Agent.Finish(done);
        await Becomes(done, "done");

        var chats = (await List())["chats"]!.AsArray();

        await Assert.That(chats.Select(chat => chat!["id"]!.GetValue<Guid>())).IsEquivalentTo([first, second]);
        await Assert.That(chats[0]!["id"]!.GetValue<Guid>()).IsEqualTo(first);
        await Assert.That(chats[0]!["firstWords"]!.GetValue<string>()).IsEqualTo("Who owns the north line?");
        await Assert.That(chats[0]!["working"]!.GetValue<bool>()).IsTrue();
        await Assert.That(chats[1]!["working"]!.GetValue<bool>()).IsFalse();
    }

    [Test]
    public async Task Opening_a_chat_makes_it_the_last_open()
    {
        var first = await NewChat();
        await Ask(first);
        await NewChat();

        var opened = await Browser.Send(HttpMethod.Post, $"/chats/{first}/open");

        await Assert.That(opened.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That((await List())["lastOpen"]!.GetValue<Guid>()).IsEqualTo(first);
    }

    [Test]
    public async Task A_new_name_is_kept_without_the_space_around_it()
    {
        var chat = await NewChat();
        await Ask(chat);

        var renamed = await Browser.Send(HttpMethod.Patch, $"/chats/{chat}", content: JsonContent.Create(new { title = "  Owners  " }));

        await Assert.That(renamed.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That((await List())["chats"]![0]!["title"]!.GetValue<string>()).IsEqualTo("Owners");
    }

    [Test]
    [Arguments("")]
    [Arguments("   ")]
    [Arguments(null)]
    [Arguments("121")]
    [Arguments("a\0b")]
    public async Task A_name_that_says_nothing_or_is_too_long_is_refused(string? title)
    {
        var chat = await NewChat();
        if (title == "121") title = new string('a', 121);

        var renamed = await Browser.Send(HttpMethod.Patch, $"/chats/{chat}", content: JsonContent.Create(new { title }));

        await Assert.That(renamed.StatusCode).IsEqualTo(HttpStatusCode.BadRequest);
    }

    [Test]
    public async Task Deleting_a_chat_stops_its_answer_and_leaves_nothing_anywhere()
    {
        var chat = await NewChat();
        await Ask(chat);

        var deleted = await Browser.Send(HttpMethod.Delete, $"/chats/{chat}");

        await Assert.That(deleted.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That(Agent.Has(chat)).IsFalse();
        await Assert.That(Agent.Server.Requests.Any(r => r.Target.Contains("/cancel"))).IsTrue();
        foreach (var table in new[] { "chat", "turn", "turn_item", "press", "answer", "agent_state" })
            await Assert.That(await TestDatabase.Ask<long>(Database, $"select count(*) from {table}")).IsEqualTo(0);
    }

    [Test]
    public async Task A_chat_is_kept_when_the_Agent_cannot_delete_its_copy()
    {
        var chat = await NewChat();
        await Ask(chat);
        Agent.Refuses = true;

        var deleted = await Browser.Send(HttpMethod.Delete, $"/chats/{chat}");

        await Assert.That(deleted.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    [Arguments("GET", "")]
    [Arguments("DELETE", "")]
    [Arguments("PATCH", "")]
    [Arguments("POST", "/open")]
    public async Task Another_persons_chat_does_not_exist_for_you(string method, string rest)
    {
        var chat = await NewChat();
        await Ask(chat);
        using var other = await AnotherPerson();

        var tried = await other.Send(new HttpMethod(method), $"/chats/{chat}{rest}",
            content: method == "PATCH" ? JsonContent.Create(new { title = "Mine now" }) : null);

        await Assert.That(tried.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That((await List(other))["chats"]!.AsArray()).IsEmpty();
        await Assert.That(await TestDatabase.Ask<string>(Database, $"select coalesce(title, 'none') from chat where id = '{chat}'"))
            .IsEqualTo("none");
    }

    [Test]
    public async Task A_person_keeps_their_chats_when_their_login_changes()
    {
        var chat = await NewChat();
        await Ask(chat);
        GitHub.Login = "rivera-renamed";
        using var later = new Browser(Studio);
        await later.SignIn();

        await Assert.That((await List(later))["chats"]![0]!["id"]!.GetValue<Guid>()).IsEqualTo(chat);
    }

    [Test]
    public async Task Chats_are_closed_to_a_person_who_is_not_signed_in()
    {
        using var stranger = new Browser(Studio);

        await Assert.That((await stranger.Get("/chats")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
    }

    [Test]
    public async Task A_change_that_did_not_come_from_Studio_is_refused()
    {
        var made = await Browser.Send(HttpMethod.Post, "/chats", fromStudio: false);

        await Assert.That(made.StatusCode).IsEqualTo(HttpStatusCode.Forbidden);
    }

    [Test]
    public async Task The_kinds_the_database_allows_are_the_kinds_the_Agent_knows()
    {
        var contract = JsonNode.Parse(await File.ReadAllTextAsync(ContractPath()))!["$defs"]!.AsObject();
        var lists = contract.SelectMany(part => Enums(part.Value!)).Select(kinds => string.Join(",", kinds.Order())).ToHashSet();

        foreach (var known in new[] { Api.Chats.Data.Press.Actions, Api.Chats.Data.Press.Outcomes, Api.Chats.Data.TurnItem.Kinds })
            await Assert.That(lists).Contains(string.Join(",", known.Order()));
    }

    static IEnumerable<string[]> Enums(JsonNode node) => node switch
    {
        JsonObject part when part["enum"] is JsonArray kinds => [[.. kinds.Select(kind => kind!.ToString())]],
        JsonObject part => part.Where(child => child.Value is not null).SelectMany(child => Enums(child.Value!)),
        JsonArray parts => parts.Where(child => child is not null).SelectMany(child => Enums(child!)),
        _ => [],
    };

    static string ContractPath()
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (!File.Exists(Path.Combine(folder.FullName, "agent/contract/question.schema.json"))) folder = folder.Parent!;
        return Path.Combine(folder.FullName, "agent/contract/question.schema.json");
    }
}

public sealed class ChatsWithoutAnAgentTests : StudioTest
{
    protected override void Adjust(Dictionary<string, string?> settings)
    {
        settings.Remove("Upstreams:Agent");
        settings.Remove("Database:ConnectionString");
    }

    [Test]
    public async Task Without_an_Agent_there_are_no_chats_and_no_database_is_needed()
    {
        await Browser.SignIn();

        await Assert.That((await Browser.Get("/chats")).StatusCode).IsEqualTo(HttpStatusCode.NotFound);
    }
}
