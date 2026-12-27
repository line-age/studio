using System.Text.Json.Nodes;

namespace Studio.Tests;

public sealed class AskingTests : ChatTest
{
    [Before(Test)]
    public async Task SignIn() => await Browser.SignIn();

    [Test]
    public async Task A_question_reaches_the_Agent_as_it_was_sent_without_token_or_cookie()
    {
        var chat = await NewChat();
        var question = Question(Guid.NewGuid(), "Quoted \0 oddly");

        await Send(chat, question);

        await Assert.That(JsonNode.DeepEquals(Agent.MessagesOf(chat.Thread).Single(), question)).IsTrue();
        var seen = Agent.Server.To($"/threads/{chat.Thread}/commands").Single();
        await Assert.That(seen.Header("Authorization")).IsNull();
        await Assert.That(seen.Header("Cookie")).IsNull();
    }

    [Test]
    public async Task The_first_question_names_a_chat_and_a_later_one_does_not()
    {
        var chat = await NewChat();

        await Ask(chat, "  Who owns\n the north line?  ");
        await Ask(chat, "And before that?");

        await Assert.That(await TitleOf(chat)).IsEqualTo("Who owns the north line?");
    }

    [Test]
    public async Task A_question_leaves_a_name_the_person_gave()
    {
        var chat = await NewChat();
        await Browser.Send(HttpMethod.Patch, $"/chats/{chat.Id}", content: JsonContent.Create(new { title = "Owners" }));

        await Ask(chat);

        await Assert.That(await TitleOf(chat)).IsEqualTo("Owners");
    }

    [Test]
    public async Task A_long_question_names_a_chat_by_its_start_and_never_by_half_a_letter()
    {
        var plain = await NewChat();
        await Ask(plain, new string('a', 300));
        var cutInALetter = await NewChat();
        await Ask(cutInALetter, new string('a', 119) + "\U0001F600 and on");

        await Assert.That(await TitleOf(plain)).IsEqualTo(new string('a', 120));
        await Assert.That(await TitleOf(cutInALetter)).IsEqualTo(new string('a', 119));
    }

    [Test]
    public async Task A_press_on_a_card_names_no_chat()
    {
        var chat = await NewChat();

        await Send(chat, Question(Guid.NewGuid(), "Search", JsonNode.Parse("""{"about":[],"action":{"kind":"search","offer":"o1"}}""")!.AsObject()));

        await Assert.That(await TitleOf(chat)).IsNull();
        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    public async Task New_chat_right_after_a_question_is_another_chat()
    {
        var chat = await NewChat();
        MadeChat? another = null;
        Agent.BeforeTaking = async () => another = await NewChat();

        await Ask(chat);

        await Assert.That(another).IsNotEqualTo(chat);
    }

    [Test]
    public async Task A_question_the_Agent_could_not_be_reached_with_leaves_the_chat_empty()
    {
        var chat = await NewChat();
        await Agent.Server.DisposeAsync();

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That(await TitleOf(chat)).IsNull();
        await Assert.That((await List())["chats"]!.AsArray()).IsEmpty();
    }

    [Test]
    public async Task A_question_the_Agent_refused_leaves_the_chat_empty_and_says_why()
    {
        var chat = await NewChat();
        Agent.RefusesTheQuestion = true;

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(await asked.Content.ReadAsStringAsync()).Contains("invalid_argument");
        await Assert.That((await List())["chats"]!.AsArray()).IsEmpty();
    }

    [Test]
    public async Task A_name_given_while_a_question_is_being_refused_is_kept()
    {
        var chat = await NewChat();
        Agent.RefusesTheQuestion = true;
        Agent.BeforeTaking = () => Browser.Send(HttpMethod.Patch, $"/chats/{chat.Id}", content: JsonContent.Create(new { title = "Alder main" }));

        await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(await TitleOf(chat)).IsEqualTo("Alder main");
    }

    [Test]
    public async Task A_new_name_given_while_a_later_question_is_being_refused_is_kept()
    {
        var chat = await NewChat();
        await Ask(chat);
        Agent.RefusesTheQuestion = true;
        Agent.BeforeTaking = () => Browser.Send(HttpMethod.Patch, $"/chats/{chat.Id}", content: JsonContent.Create(new { title = "Alder main" }));

        await Send(chat, Question(Guid.NewGuid(), "And its diameter?"));

        await Assert.That(await TitleOf(chat)).IsEqualTo("Alder main");
    }

    [Test]
    public async Task A_question_whose_start_was_not_confirmed_keeps_its_chat_listed()
    {
        var chat = await NewChat();
        Agent.LosesTheAnswerToStart = true;

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    [Arguments("""{"method":"input.respond","params":{}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"human","id":"6f1d1b1e00004000a000000000000001","additional_kwargs":{"question":{"words":"Who?","about":[]}}}]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"ai","id":"6f1d1b1e-0000-4000-a000-000000000001"}]}}}""")]
    [Arguments("""{"method":"run.start","params":{"input":{"messages":[{"type":"human","id":"6f1d1b1e-0000-4000-a000-000000000001","additional_kwargs":{"question":{"words":"","action":{"kind":"fresh_start"}}}}]}}}""")]
    public async Task Only_a_question_can_be_sent(string command)
    {
        var chat = await NewChat();

        var sent = await Browser.Send(HttpMethod.Post, $"/agent/threads/{chat.Thread}/commands",
            content: new StringContent(command, System.Text.Encoding.UTF8, "application/json"));

        await Assert.That(sent.StatusCode).IsEqualTo(HttpStatusCode.BadRequest);
        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/commands")).IsEmpty();
    }

    [Test]
    public async Task Broken_text_in_a_question_is_never_a_crash()
    {
        var chat = await NewChat();
        var command = Command(Question(Guid.NewGuid(), "WORDS")).ToJsonString().Replace("WORDS", "\\ud800");

        var sent = await Browser.Send(HttpMethod.Post, $"/agent/threads/{chat.Thread}/commands",
            content: new StringContent(command, System.Text.Encoding.UTF8, "application/json"));

        await Assert.That((int)sent.StatusCode).IsLessThan(500);
    }

    [Test]
    [Arguments(true)]
    [Arguments(false)]
    public async Task A_chat_deleted_while_its_question_starts_leaves_nothing_with_the_Agent(bool answerIsLost)
    {
        var chat = await NewChat();
        Agent.LosesTheAnswerToStart = answerIsLost;
        Agent.BeforeTaking = () => Browser.Send(HttpMethod.Delete, $"/chats/{chat.Id}");

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"));

        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(Agent.Has(chat.Thread)).IsFalse();
    }
}
