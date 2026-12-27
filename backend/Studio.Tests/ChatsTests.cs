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
        await Assert.That(Agent.Has(made[0].Thread)).IsTrue();
        var list = await List();
        await Assert.That(list["chats"]!.AsArray()).IsEmpty();
        await Assert.That(list["lastOpen"]!.GetValue<long>()).IsEqualTo(made[0].Id);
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

        var chats = (await List())["chats"]!.AsArray();

        await Assert.That(chats.Select(chat => chat!["id"]!.GetValue<long>())).IsEquivalentTo([first.Id, second.Id]);
        await Assert.That(chats[0]!["id"]!.GetValue<long>()).IsEqualTo(first.Id);
        await Assert.That(chats[0]!["title"]!.GetValue<string>()).IsEqualTo("Who owns the north line?");
        await Assert.That(chats[0]!["working"]!.GetValue<bool>()).IsTrue();
        await Assert.That(chats[1]!["working"]!.GetValue<bool>()).IsFalse();
    }

    [Test]
    public async Task Ids_count_up_one_by_one_and_the_thread_is_the_one_the_Agent_made()
    {
        var first = await NewChat();
        await Ask(first);
        await List();
        var second = await NewChat();

        await Assert.That(first.Id).IsEqualTo(1);
        await Assert.That(second.Id).IsEqualTo(2);
        await Assert.That(Agent.Has(first.Thread) && Agent.Has(second.Thread)).IsTrue();
        await Assert.That((await List())["chats"]![0]!["threadId"]!.GetValue<Guid>()).IsEqualTo(first.Thread);
    }

    [Test]
    public async Task A_new_chat_is_not_made_while_the_Agent_is_down()
    {
        Agent.Refuses = true;

        var made = await Browser.Send(HttpMethod.Post, "/chats");

        await Assert.That(made.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That(await TestDatabase.Ask<long>(Database, "select count(*) from chats")).IsEqualTo(0);
    }

    [Test]
    public async Task Opening_a_chat_makes_it_the_last_open()
    {
        var first = await NewChat();
        await Ask(first);
        await NewChat();

        var opened = await Browser.Send(HttpMethod.Post, $"/chats/{first.Id}/open");

        await Assert.That(opened.StatusCode).IsEqualTo(HttpStatusCode.OK);
        await Assert.That((await List())["lastOpen"]!.GetValue<long>()).IsEqualTo(first.Id);
    }

    [Test]
    public async Task A_new_name_is_kept_without_the_space_around_it()
    {
        var chat = await NewChat();
        await Ask(chat);

        var renamed = await Browser.Send(HttpMethod.Patch, $"/chats/{chat.Id}", content: JsonContent.Create(new { title = "  Owners  " }));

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

        var renamed = await Browser.Send(HttpMethod.Patch, $"/chats/{chat.Id}", content: JsonContent.Create(new { title }));

        await Assert.That(renamed.StatusCode).IsEqualTo(HttpStatusCode.BadRequest);
    }

    [Test]
    public async Task Deleting_a_chat_stops_its_answer_and_leaves_nothing_anywhere()
    {
        var chat = await NewChat();
        await Ask(chat);

        var deleted = await Browser.Send(HttpMethod.Delete, $"/chats/{chat.Id}");

        await Assert.That(deleted.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That(Agent.Has(chat.Thread)).IsFalse();
        await Assert.That(Agent.Server.Requests.Any(r => r.Target.Contains("/cancel"))).IsTrue();
        await Assert.That(await TestDatabase.Ask<long>(Database, "select count(*) from chats")).IsEqualTo(0);
    }

    [Test]
    public async Task A_chat_is_kept_when_the_Agent_cannot_delete_its_copy()
    {
        var chat = await NewChat();
        await Ask(chat);
        Agent.Refuses = true;

        var deleted = await Browser.Send(HttpMethod.Delete, $"/chats/{chat.Id}");

        await Assert.That(deleted.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    [Arguments("DELETE", "")]
    [Arguments("PATCH", "")]
    [Arguments("POST", "/open")]
    [Arguments("POST", "/stop")]
    public async Task Another_persons_chat_does_not_exist_for_you(string method, string rest)
    {
        var chat = await NewChat();
        await Ask(chat);
        using var other = await AnotherPerson();

        var tried = await other.Send(new HttpMethod(method), $"/chats/{chat.Id}{rest}",
            content: method == "PATCH" ? JsonContent.Create(new { title = "Mine now" }) : null);

        await Assert.That(tried.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That((await List(other))["chats"]!.AsArray()).IsEmpty();
        await Assert.That(await TitleOf(chat)).IsEqualTo("Who owns this?");
        await Assert.That(Agent.Server.Requests.Any(r => r.Target.Contains("/cancel"))).IsFalse();
    }

    [Test]
    public async Task Stopping_a_chat_cancels_its_answer_and_keeps_the_chat()
    {
        var chat = await NewChat();
        await Ask(chat);

        var stopped = await Browser.Send(HttpMethod.Post, $"/chats/{chat.Id}/stop");

        await Assert.That(stopped.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That((await List())["chats"]!.AsArray().Single()!["working"]!.GetValue<bool>()).IsFalse();
        await Assert.That(Agent.Has(chat.Thread)).IsTrue();
    }

    [Test]
    public async Task Stopping_a_chat_that_is_not_being_answered_cancels_nothing()
    {
        var chat = await NewChat();
        Agent.Finish(await Ask(chat));

        var stopped = await Browser.Send(HttpMethod.Post, $"/chats/{chat.Id}/stop");

        await Assert.That(stopped.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That(Agent.Server.Requests.Any(r => r.Target.Contains("/cancel"))).IsFalse();
    }

    [Test]
    public async Task A_stop_the_Agent_did_not_answer_is_not_said_to_have_worked()
    {
        var chat = await NewChat();
        await Ask(chat);
        Agent.Refuses = true;

        var stopped = await Browser.Send(HttpMethod.Post, $"/chats/{chat.Id}/stop");

        await Assert.That(stopped.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
    }

    [Test]
    public async Task A_person_keeps_their_chats_when_their_login_changes()
    {
        var chat = await NewChat();
        await Ask(chat);
        GitHub.Login = "rivera-renamed";
        using var later = new Browser(Studio);
        await later.SignIn();

        await Assert.That((await List(later))["chats"]![0]!["id"]!.GetValue<long>()).IsEqualTo(chat.Id);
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
    public async Task The_list_is_read_without_the_Agent_and_then_marks_nothing_as_working()
    {
        var chat = await NewChat();
        await Ask(chat);
        Agent.Refuses = true;

        var line = (await List())["chats"]!.AsArray().Single()!;

        await Assert.That(line["title"]!.GetValue<string>()).IsEqualTo("Who owns this?");
        await Assert.That(line["working"]!.GetValue<bool>()).IsFalse();
    }

    [Test]
    public async Task Opening_a_chat_whose_answer_failed_leaves_it_free_for_the_next_question()
    {
        var chat = await NewChat();
        Agent.Fail(await Ask(chat));

        await Open(chat);

        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/state").Count()).IsEqualTo(1);
    }

    [Test]
    public async Task Opening_a_chat_that_is_being_answered_leaves_it_alone()
    {
        var chat = await NewChat();
        await Ask(chat);

        await Open(chat);

        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/state")).IsEmpty();
    }

    [Test]
    public async Task A_chat_the_Agent_lost_opens_empty_and_can_be_asked_in()
    {
        var chat = await NewChat();
        await Ask(chat, "Who owns the north line?");
        Agent.Forget();

        var opened = await Open(chat);

        await Assert.That(opened.StatusCode).IsEqualTo(HttpStatusCode.OK);
        await Assert.That(Agent.MessagesOf(chat.Thread)).IsEmpty();
        await Assert.That(await TitleOf(chat)).IsEqualTo("Who owns the north line?");
    }

    [Test]
    public async Task A_chat_does_not_open_while_the_Agent_is_down()
    {
        var chat = await NewChat();
        Agent.Refuses = true;

        await Assert.That((await Open(chat)).StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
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
