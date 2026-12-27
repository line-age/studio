namespace Studio.Tests;

public sealed class ThreadOwnerTests : ChatTest
{
    [Before(Test)]
    public async Task SignIn() => await Browser.SignIn();

    [Test]
    [Arguments("GET", "state")]
    [Arguments("POST", "state")]
    [Arguments("POST", "history")]
    [Arguments("POST", "stream/events")]
    [Arguments("POST", "runs/6f1d1b1e-0000-4000-a000-000000000001/cancel")]
    public async Task What_the_chat_needs_reaches_its_own_thread_only(string method, string rest)
    {
        var chat = await NewChat();
        await Ask(chat);
        using var other = await AnotherPerson();

        var theirs = await other.Send(new HttpMethod(method), $"/agent/threads/{chat.Thread}/{rest}");

        await Assert.That(theirs.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/{rest}")).IsEmpty();
        await Browser.Send(new HttpMethod(method), $"/agent/threads/{chat.Thread}/{rest}");
        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/{rest}").Count()).IsEqualTo(1);
    }

    [Test]
    public async Task Another_person_cannot_ask_in_your_chat()
    {
        var chat = await NewChat();
        using var other = await AnotherPerson();

        var asked = await Send(chat, Question(Guid.NewGuid(), "Who owns this?"), other);

        await Assert.That(asked.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/commands")).IsEmpty();
    }

    [Test]
    [Arguments("GET", "/agent/threads/{0}")]
    [Arguments("DELETE", "/agent/threads/{0}")]
    [Arguments("PATCH", "/agent/threads/{0}")]
    [Arguments("PUT", "/agent/threads/{0}/state")]
    [Arguments("POST", "/agent/threads/{0}/copy")]
    [Arguments("POST", "/agent/threads/{0}/runs")]
    [Arguments("POST", "/agent/threads/{0}/runs/crons")]
    [Arguments("POST", "/agent/threads/search")]
    [Arguments("POST", "/agent/threads")]
    [Arguments("POST", "/agent/runs/stream")]
    [Arguments("GET", "/agent/ok")]
    public async Task Nothing_else_of_the_Agent_is_open(string method, string path)
    {
        var chat = await NewChat();
        var before = Agent.Server.Requests.Count;

        var tried = await Browser.Send(new HttpMethod(method), string.Format(path, chat.Thread));

        await Assert.That(tried.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(Agent.Server.Requests.Count).IsEqualTo(before);
    }

    [Test]
    [Arguments(@"/agent/threads/{0}/state/..\..\{1}/state")]
    [Arguments(@"/agent/threads/{0}\..\{1}/state")]
    [Arguments("/agent/threads/{0}/../{1}/state")]
    [Arguments("/agent/threads/{0}/%2e%2e/{1}/state")]
    [Arguments("/agent/threads/{0}/..%2F{1}/state")]
    [Arguments("/agent//threads/{1}/state")]
    [Arguments("http://localhost/agent/threads/{0}/state/../../{1}/state")]
    public async Task A_path_that_reads_two_ways_never_reaches_another_persons_thread(string path)
    {
        var theirs = await NewChat();
        await Ask(theirs);
        using var other = await AnotherPerson();
        var mine = await NewChat(other);

        await other.SendRaw("GET", string.Format(path, mine.Thread, theirs.Thread));

        await Assert.That(Agent.Server.Requests.Where(r => r.Method == "GET" && r.Target.Contains($"{theirs.Thread}/state"))).IsEmpty();
    }

    [Test]
    public async Task The_Agent_is_closed_to_a_person_who_is_not_signed_in()
    {
        var chat = await NewChat();
        using var stranger = new Browser(Studio);

        await Assert.That((await stranger.Get($"/agent/threads/{chat.Thread}/state")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(Agent.Server.To($"/threads/{chat.Thread}/state")).IsEmpty();
    }

    [Test]
    public async Task The_Agent_gets_no_token_and_no_cookie()
    {
        var chat = await NewChat();

        await Browser.Send(HttpMethod.Get, $"/agent/threads/{chat.Thread}/state", authorization: "Bearer forged");

        var seen = Agent.Server.To($"/threads/{chat.Thread}/state").Single();
        await Assert.That(seen.Header("Authorization")).IsNull();
        await Assert.That(seen.Header("Cookie")).IsNull();
    }

    [Test]
    public async Task The_Agents_answer_arrives_as_it_is_written()
    {
        var chat = await NewChat();
        var clock = System.Diagnostics.Stopwatch.StartNew();

        using var response = await Browser.Stream(HttpMethod.Post, $"/agent/threads/{chat.Thread}/stream/events");
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());
        var first = await reader.ReadLineAsync();
        var firstAt = clock.Elapsed;

        await Assert.That(first).IsEqualTo("data: first");
        await Assert.That(firstAt).IsLessThan(TimeSpan.FromSeconds(1.5));
        await Assert.That(await reader.ReadToEndAsync()).Contains("data: second");
    }
}
