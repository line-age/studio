using Studio.Api.Chats;

namespace Studio.Tests;

public sealed class EarlierChatTests : ChatTest
{
    static readonly Guid Earlier = EarlierChat.ThreadIdFor("Rivera-Test");

    [Before(Test)]
    public async Task SignIn()
    {
        await Browser.SignIn();
        var turn = Guid.NewGuid();
        Agent.Hold(Earlier, Question(turn, "Who owned it?"), FakeAgent.Reply(turn, "Unknown."), Question(Guid.NewGuid(), "And before?"));
    }

    [Test]
    public async Task The_one_chat_a_person_had_before_becomes_their_first_chat()
    {
        var list = await List();

        await Assert.That(list["chats"]![0]!["threadId"]!.GetValue<Guid>()).IsEqualTo(Earlier);
        await Assert.That(list["chats"]![0]!["title"]!.GetValue<string>()).IsEqualTo("Who owned it?");
        await Assert.That(list["lastOpen"]!.GetValue<long>()).IsEqualTo(list["chats"]![0]!["id"]!.GetValue<long>());
    }

    [Test]
    public async Task It_is_looked_for_again_when_the_Agent_was_down()
    {
        Agent.Refuses = true;
        await Assert.That((await List())["chats"]!.AsArray()).IsEmpty();
        Agent.Refuses = false;

        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    public async Task Deleted_it_does_not_come_back()
    {
        var id = (await List())["chats"]![0]!["id"]!.GetValue<long>();

        await Browser.Send(HttpMethod.Delete, $"/chats/{id}");

        await Assert.That((await List())["chats"]!.AsArray()).IsEmpty();
    }

    [Test]
    public async Task A_second_person_with_the_same_login_does_not_get_it()
    {
        await List();
        GitHub.Id = 778;
        using var second = new Browser(Studio);
        await second.SignIn();

        await Assert.That((await List(second))["chats"]!.AsArray()).IsEmpty();
        await Assert.That((await List())["chats"]!.AsArray().Count).IsEqualTo(1);
    }

    [Test]
    public async Task It_is_found_by_the_id_Studio_gave_it()
    {
        await Assert.That(EarlierChat.ThreadIdFor("Example-Reviewer")).IsEqualTo(Guid.Parse("63c00501-fe33-4dce-a90f-5a7b0a490920"));
    }

    [Test]
    public async Task Lists_read_together_the_first_time_bring_it_in_once()
    {
        var lists = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => List()));

        await Assert.That(lists.All(list => list["chats"]!.AsArray().Count == 1)).IsTrue();
    }
}
