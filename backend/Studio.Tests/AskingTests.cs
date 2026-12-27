using System.Text.Json.Nodes;
using Microsoft.Extensions.Time.Testing;

namespace Studio.Tests;

public sealed class AskingTests : ChatTest
{
    [Before(Test)]
    public async Task SignIn() => await Browser.SignIn();

    [Test]
    public async Task A_question_is_kept_before_it_is_answered_and_the_Agent_gets_it_without_token_or_cookie()
    {
        var chat = await NewChat();

        var turn = await Ask(chat, "Who owns this?");

        await Assert.That(await StateOf(turn)).IsEqualTo("running");
        var seen = Agent.Server.To($"/threads/{chat}/commands").Single();
        await Assert.That(seen.Header("Authorization")).IsNull();
        await Assert.That(seen.Header("Cookie")).IsNull();
    }

    [Test]
    public async Task An_answer_is_saved_with_nobody_looking_and_the_whole_chat_reads_back_as_it_was()
    {
        var chat = await NewChat();
        var turn = Guid.NewGuid();
        var question = Question(turn, "Search here", JsonNode.Parse("""
            {"about":[{"kind":"section","id":"s1"},{"kind":"claim","id":"c1","on":{"sectionId":"s1","attribute":"owner"}}],
             "network":"natural-gas","view":{"scope":"all"},
             "action":{"kind":"outcome","offer":"o1","state":"done","detail":"saved","section_id":"s1","attribute":"owner"}}
            """)!.AsObject(), JsonNode.Parse("""{"zoom":4,"center":[1,2]}""")!.AsObject());
        var expected = question.DeepClone();
        await Send(chat, question);

        Agent.Finish(turn, "Quoted \0 oddly", new JsonObject { ["runs"] = new JsonObject { ["z"] = 1, ["a"] = 2 } });
        await Becomes(turn, "done");

        var saved = await Saved(chat);
        await Assert.That(JsonNode.DeepEquals(saved[0], expected)).IsTrue().Because(saved[0]!.ToJsonString());
        await Assert.That(saved[1]!["content"]!.GetValue<string>()).IsEqualTo("Quoted \0 oddly");
        await Assert.That(await TestDatabase.Ask<string>(Database, "select cite::text from agent_state")).Contains("runs");
    }

    [Test]
    [Arguments("interrupted", "stopped")]
    [Arguments("error", "failed")]
    [Arguments("timeout", "failed")]
    [Arguments("success", "failed")]
    public async Task An_answer_that_did_not_arrive_says_how_it_ended(string run, string state)
    {
        var turn = await Ask(await NewChat());

        Agent.End(turn, run);

        await Becomes(turn, state);
    }

    [Test]
    public async Task The_same_question_sent_twice_is_asked_once()
    {
        var chat = await NewChat();
        var turn = await Ask(chat);

        var again = await Send(chat, Question(turn, "Who owns this?"));

        await Assert.That(again.StatusCode).IsEqualTo(HttpStatusCode.Conflict);
        await Assert.That(Agent.Server.To($"/threads/{chat}/commands").Count()).IsEqualTo(1);
    }

    [Test]
    public async Task Questions_sent_together_each_get_their_own_place()
    {
        var chat = await NewChat();

        await Task.WhenAll(Enumerable.Range(0, 5).Select(n => Ask(chat, $"Question {n}")));

        await Assert.That(await TestDatabase.Ask<string>(Database, "select string_agg(position::text, ',' order by position) from turn"))
            .IsEqualTo("0,1,2,3,4");
    }

    [Test]
    public async Task A_question_the_Agent_could_not_be_reached_with_is_not_kept()
    {
        var chat = await NewChat();
        await Agent.Server.DisposeAsync();

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That(await TestDatabase.Ask<long>(Database, "select count(*) from turn")).IsEqualTo(0);
    }

    [Test]
    public async Task A_question_the_Agent_refused_is_not_kept_and_its_words_come_back()
    {
        var chat = await NewChat();
        Agent.RefusesTheQuestion = true;

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(await asked.Content.ReadAsStringAsync()).Contains("invalid_argument");
        await Assert.That(await TestDatabase.Ask<long>(Database, "select count(*) from turn")).IsEqualTo(0);
    }

    [Test]
    [Arguments("""{"method":"input.respond","params":{}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"human","id":"6f1d1b1e00004000a000000000000001","additional_kwargs":{"question":{"words":"Who?","about":[]}}}]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"ai","id":"6f1d1b1e-0000-4000-a000-000000000001"}]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"human","id":"6f1d1b1e-0000-4000-a000-000000000001","additional_kwargs":{"question":{"words":"","action":{"kind":"fresh_start"}}}}]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"human","id":"6f1d1b1e-0000-4000-a000-000000000001","additional_kwargs":{"question":{"words":"","action":{"kind":"erase"}}}}]}}}""")]
    public async Task Only_a_question_can_be_sent(string command)
    {
        var chat = await NewChat();

        var sent = await Browser.Send(HttpMethod.Post, $"/agent/threads/{chat}/commands",
            content: new StringContent(command, System.Text.Encoding.UTF8, "application/json"));

        await Assert.That(sent.StatusCode).IsEqualTo(HttpStatusCode.BadRequest);
        await Assert.That(Agent.Server.To($"/threads/{chat}/commands")).IsEmpty();
    }

    [Test]
    public async Task Broken_text_in_a_question_is_never_a_crash()
    {
        var chat = await NewChat();
        var command = Command(Question(Guid.NewGuid(), "WORDS")).ToJsonString().Replace("WORDS", "\\ud800");

        var sent = await Browser.Send(HttpMethod.Post, $"/agent/threads/{chat}/commands",
            content: new StringContent(command, System.Text.Encoding.UTF8, "application/json"));

        await Assert.That((int)sent.StatusCode).IsLessThan(500);
    }

    [Test]
    public async Task An_answer_that_failed_leaves_the_chat_free_for_the_next_question()
    {
        var chat = await NewChat();
        var turn = await Ask(chat);

        Agent.End(turn, "error");
        await Becomes(turn, "failed");

        await Assert.That(Agent.Server.To($"/threads/{chat}/state").Count()).IsEqualTo(1);
    }

    [Test]
    [Arguments(true)]
    [Arguments(false)]
    public async Task A_chat_deleted_while_its_question_starts_leaves_nothing_with_the_Agent(bool answerIsLost)
    {
        var chat = await NewChat();
        Agent.LosesTheAnswerToStart = answerIsLost;
        Agent.BeforeTaking = () => Browser.Send(HttpMethod.Delete, $"/chats/{chat}");

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(Agent.Has(chat)).IsFalse();
    }
}

public sealed class LostStartTests : ChatTest
{
    readonly FakeTimeProvider _time = new(DateTimeOffset.UtcNow);

    protected override TimeProvider Time => _time;

    [Test]
    public async Task A_question_whose_start_was_never_confirmed_is_found_by_its_run()
    {
        await Browser.SignIn();
        var chat = await NewChat();
        Agent.LosesTheAnswerToStart = true;
        var turn = Guid.NewGuid();
        await Send(chat, Question(turn, "Who owns this?"));
        Agent.Finish(turn);

        await Pass(TimeSpan.FromSeconds(40));

        await Assert.That(await StateOf(turn)).IsEqualTo("done");
    }

    [Test]
    public async Task A_question_no_run_took_ends_as_failed_after_a_while()
    {
        await Browser.SignIn();
        var chat = await NewChat();
        Agent.LosesTheAnswerToStart = true;
        var turn = Guid.NewGuid();
        await Send(chat, Question(turn, "Who owns this?"));
        Agent.Hold(chat);

        await Pass(TimeSpan.FromSeconds(20));
        await Assert.That(await StateOf(turn)).IsEqualTo("running");
        await Pass(TimeSpan.FromSeconds(20));

        await Assert.That(await StateOf(turn)).IsEqualTo("failed");
    }

    [Test]
    public async Task An_answer_that_ended_but_is_not_saved_yet_is_never_thrown_away_by_opening_the_chat()
    {
        await Browser.SignIn();
        var chat = await NewChat();
        var first = await Ask(chat);
        Agent.Finish(first);
        await Pass(TimeSpan.FromSeconds(8));
        var second = await Ask(chat, "And before that?");
        Agent.ForgetAllButTheLast(chat);
        Agent.Finish(second);

        await Browser.Send(HttpMethod.Post, $"/chats/{chat}/open");
        await Pass(TimeSpan.FromSeconds(8));

        await Assert.That(await StateOf(second)).IsEqualTo("done");
    }

    async Task Pass(TimeSpan time)
    {
        for (var passed = TimeSpan.Zero; passed < time; passed += TimeSpan.FromSeconds(4))
        {
            _time.Advance(TimeSpan.FromSeconds(4));
            await Task.Delay(300);
        }
    }
}
