using System.Text.Json.Nodes;
using Studio.Api.Chats;

namespace Studio.Tests;

public sealed class RestoringTests : ChatTest
{
    static readonly Guid Earlier = EarlierChat.ThreadIdFor("Rivera-Test");

    [Before(Test)]
    public async Task SignIn() => await Browser.SignIn();

    [Test]
    public async Task A_chat_the_Agent_lost_is_given_back_whole_when_it_is_opened()
    {
        var chat = await NewChat();
        var turn = await Ask(chat);
        Agent.Finish(turn, "Unknown.", new JsonObject { ["findings"] = new JsonObject { ["f1"] = "kept" } });
        await Becomes(turn, "done");
        var before = Agent.MessagesOf(chat).ToJsonString();
        Agent.Forget();

        var opened = await Open(chat);

        await Assert.That(opened.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That(JsonNode.DeepEquals(Agent.MessagesOf(chat), JsonNode.Parse(before))).IsTrue();
        await Assert.That(Agent.CiteOf(chat)!["findings"]!["f1"]!.GetValue<string>()).IsEqualTo("kept");
    }

    [Test]
    public async Task What_a_question_names_in_its_words_comes_back_with_it()
    {
        var chat = await NewChat();
        var turn = Guid.NewGuid();
        var asked = Question(turn, "Compare @A to B and @North line, @A to B", Named());
        asked["additional_kwargs"]!["tags"] = JsonNode.Parse("""
            [{"start":8,"end":15,"kind":"section","ids":["s-1"]},
             {"start":20,"end":31,"kind":"sections","ids":["s-2","s-3"]},
             {"start":33,"end":40,"kind":"section","ids":["s-1"]}]
            """);
        await Send(chat, asked);
        Agent.Finish(turn);
        await Becomes(turn, "done");
        var before = Agent.MessagesOf(chat).ToJsonString();
        Agent.Forget();

        await Open(chat);

        await Assert.That(JsonNode.DeepEquals(Agent.MessagesOf(chat), JsonNode.Parse(before))).IsTrue();
    }

    [Test]
    [Arguments("""[{"start":8,"end":90,"kind":"section","ids":["s-1"]}]""")]
    [Arguments("""[{"start":8,"end":8,"kind":"section","ids":["s-1"]}]""")]
    [Arguments("""[{"start":-1,"end":8,"kind":"section","ids":["s-1"]}]""")]
    [Arguments("""[{"start":0,"end":8,"kind":"town","ids":["s-1"]}]""")]
    [Arguments("""["x", {"start":"0"}]""")]
    [Arguments("\"x\"")]
    public async Task A_tag_that_fits_no_words_is_left_out_and_the_question_kept(string tags)
    {
        var chat = await NewChat();
        var asked = Question(Guid.NewGuid(), "Compare @A to B", Named());
        asked["additional_kwargs"]!["tags"] = JsonNode.Parse(tags);

        await Assert.That((await Send(chat, asked)).StatusCode).IsEqualTo(HttpStatusCode.OK);

        await Assert.That((await Saved(chat))[0]!["additional_kwargs"]!.AsObject().ContainsKey("tags")).IsFalse();
    }

    static JsonObject Named() => JsonNode.Parse("""
        {"about":[{"kind":"section","id":"s-1"},{"kind":"section","id":"s-2"},{"kind":"section","id":"s-3"}],"network":"gas"}
        """)!.AsObject();

    [Test]
    public async Task A_thread_that_is_behind_the_record_is_replaced()
    {
        var chat = await NewChat();
        var turn = await Ask(chat);
        Agent.Finish(turn);
        await Becomes(turn, "done");
        Agent.Hold(chat);

        await Open(chat);

        await Assert.That(Agent.MessagesOf(chat).Count).IsEqualTo(2);
    }

    [Test]
    public async Task A_chat_that_is_being_answered_is_left_alone()
    {
        var chat = await NewChat();
        await Ask(chat);

        await Open(chat);

        await Assert.That(Agent.Server.Requests.Any(r => r.Method == "DELETE")).IsFalse();
    }

    [Test]
    public async Task Giving_a_chat_back_that_did_not_take_is_an_error_not_an_empty_chat()
    {
        var chat = await NewChat();
        var turn = await Ask(chat);
        Agent.Finish(turn);
        await Becomes(turn, "done");
        Agent.Forget();
        Agent.TakesNothingBack = true;

        await Assert.That((await Open(chat)).StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
    }

    [Test]
    public async Task The_one_chat_a_person_had_before_becomes_their_first_saved_chat()
    {
        var turn = Guid.NewGuid();
        var stopped = Guid.NewGuid();
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."), Question(stopped, "And before?"));

        var list = await List();

        await Assert.That(list["chats"]![0]!["id"]!.GetValue<Guid>()).IsEqualTo(Earlier);
        await Assert.That(list["lastOpen"]!.GetValue<Guid>()).IsEqualTo(Earlier);
        await Assert.That((await Saved(Earlier)).Count).IsEqualTo(3);
        await Assert.That(await StateOf(stopped)).IsEqualTo("stopped");
    }

    [Test]
    public async Task The_earlier_chat_is_looked_for_again_when_the_Agent_was_down()
    {
        var turn = Guid.NewGuid();
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."));
        Agent.Refuses = true;
        await Assert.That((await List())["chats"]!.AsArray()).IsEmpty();
        Agent.Refuses = false;

        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    public async Task An_earlier_chat_that_was_deleted_does_not_come_back()
    {
        var turn = Guid.NewGuid();
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."));
        await List();
        await Browser.Send(HttpMethod.Delete, $"/chats/{Earlier}");
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."));

        await Assert.That((await List())["chats"]!.AsArray()).IsEmpty();
    }

    [Test]
    public async Task A_second_person_with_the_same_login_does_not_get_the_first_ones_chat()
    {
        var turn = Guid.NewGuid();
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."));
        await List();
        GitHub.Id = 778;
        using var second = new Browser(Studio);
        await second.SignIn();

        await Assert.That((await List(second))["chats"]!.AsArray()).IsEmpty();
    }

    [Test]
    public async Task The_earlier_chat_is_found_by_the_id_Studio_gave_it()
    {
        await Assert.That(EarlierChat.ThreadIdFor("Example-Reviewer")).IsEqualTo(Guid.Parse("63c00501-fe33-4dce-a90f-5a7b0a490920"));
    }

    [Test]
    public async Task Lists_read_together_the_first_time_bring_the_earlier_chat_in_once()
    {
        var turn = Guid.NewGuid();
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."));

        var lists = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => List()));

        await Assert.That(lists.All(list => list["chats"]!.AsArray().Count == 1)).IsTrue();
    }

    [Test]
    public async Task A_question_in_a_chat_the_Agent_lost_is_asked_with_the_whole_chat_behind_it()
    {
        var chat = await NewChat();
        var first = await Ask(chat);
        Agent.Finish(first, cite: Paid());
        await Becomes(first, "done");
        Agent.Forget();

        await Ask(chat, "And before that?");

        await Assert.That(Agent.MessagesOf(chat).Count).IsEqualTo(3);
        await Assert.That(JsonNode.DeepEquals(Agent.CiteOf(chat), Paid())).IsTrue();
    }

    [Test]
    public async Task What_a_paid_search_found_is_not_replaced_by_a_thread_that_lost_it()
    {
        var chat = await NewChat();
        var first = await Ask(chat);
        Agent.Finish(first, cite: Paid());
        await Becomes(first, "done");
        var second = await Ask(chat, "And before that?");
        Agent.ForgetAllButTheLast(chat);

        Agent.Finish(second, cite: new JsonObject { ["findings"] = new JsonObject() });
        await Becomes(second, "done");

        await Assert.That(await TestDatabase.Ask<string>(Database, "select cite::text from agent_state")).Contains("f1");
    }

    static JsonObject Paid() => new() { ["findings"] = new JsonObject { ["f1"] = "Example Pipe Line Co." } };

    Task<HttpResponseMessage> Open(Guid chat) => Browser.Send(HttpMethod.Post, $"/chats/{chat}/open");
}
