using System.Text.Json;

namespace Studio.Tests;

public sealed class ProxyTests : StudioTest
{
    [Test]
    public async Task Store_is_closed_to_a_person_who_is_not_signed_in()
    {
        var read = await Browser.Get("/store/sections");

        await Assert.That(read.StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(await read.Content.ReadAsStringAsync()).IsEqualTo("""{"error":"sign in to Studio"}""");
        await Assert.That(Store.Server.To("/sections")).IsEmpty();
    }

    [Test]
    public async Task A_read_reaches_store_without_the_prefix_with_the_persons_token_and_no_cookie()
    {
        await Browser.SignIn();

        var read = await Browser.Get("/store/sections?network=gas&limit=2");

        await Assert.That(read.StatusCode).IsEqualTo(HttpStatusCode.OK);
        var seen = Store.Server.To("/sections").Single();
        await Assert.That(seen.Target).IsEqualTo("/sections?network=gas&limit=2");
        await Assert.That(seen.Header("Authorization")).IsEqualTo($"Bearer {GitHub.Token}");
        await Assert.That(seen.Header("Cookie")).IsNull();
        await Assert.That(seen.Header("X-Forwarded-Host")).IsEqualTo("localhost");
    }

    [Test]
    public async Task A_token_sent_by_the_browser_never_reaches_store()
    {
        await Browser.SignIn();

        await Browser.Send(HttpMethod.Get, "/store/sections", authorization: "Bearer forged");

        await Assert.That(Store.Server.To("/sections").Single().Header("Authorization"))
            .IsEqualTo($"Bearer {GitHub.Token}");
    }

    [Test]
    [Arguments("/store/sections/a%2Fb")]
    [Arguments("/STORE/sections/a%2Fb")]
    public async Task An_encoded_slash_in_a_path_reaches_store_still_encoded(string path)
    {
        await Browser.SignIn();

        await Browser.Get(path);

        await Assert.That(Store.Server.To("/sections").Single().Target).IsEqualTo("/sections/a%2Fb");
    }

    [Test]
    public async Task A_write_from_Studio_reaches_store_with_its_body_and_stores_answer_comes_back_unchanged()
    {
        await Browser.SignIn();

        var write = await Browser.Send(HttpMethod.Post, "/store/refused", content: JsonContent.Create(new { owner = "x" }));

        await Assert.That((int)write.StatusCode).IsEqualTo(422);
        await Assert.That(await write.Content.ReadAsStringAsync()).IsEqualTo("""{"detail":"store says no"}""");
        await Assert.That(Store.Server.To("/refused").Single().Body).IsEqualTo("""{"owner":"x"}""");
    }

    [Test]
    [Arguments(false, null)]
    [Arguments(true, "https://evil.example")]
    [Arguments(true, "http://localhost:8080")]
    public async Task A_write_that_did_not_come_from_Studio_is_refused_before_store(bool studioHeader, string? origin)
    {
        await Browser.SignIn();

        var write = await Browser.Send(HttpMethod.Post, "/store/sections", fromStudio: studioHeader, origin: origin,
            content: JsonContent.Create(new { }));

        await Assert.That(write.StatusCode).IsEqualTo(HttpStatusCode.Forbidden);
        await Assert.That(Store.Server.To("/sections")).IsEmpty();
    }

    [Test]
    public async Task A_write_from_another_site_is_refused_even_signed_out()
    {
        var write = await Browser.Send(HttpMethod.Delete, "/store/sections/1", fromStudio: false);

        await Assert.That(write.StatusCode).IsEqualTo(HttpStatusCode.Forbidden);
    }

    [Test]
    public async Task The_Agent_gets_no_token_and_no_cookie()
    {
        await Browser.SignIn();

        var ask = await Browser.Send(HttpMethod.Post, "/agent/chat", authorization: "Bearer forged",
            content: JsonContent.Create(new { question = "who owns this?" }));

        await Assert.That(ask.StatusCode).IsEqualTo(HttpStatusCode.OK);
        var seen = Agent.To("/chat").Single();
        await Assert.That(seen.Header("Authorization")).IsNull();
        await Assert.That(seen.Header("Cookie")).IsNull();
        await Assert.That(seen.Body).IsEqualTo("""{"question":"who owns this?"}""");
    }

    [Test]
    public async Task The_Agent_is_closed_to_a_person_who_is_not_signed_in()
    {
        var ask = await Browser.Get("/agent/ok");

        await Assert.That(ask.StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(Agent.To("/ok")).IsEmpty();
    }

    [Test]
    public async Task The_Agents_answer_arrives_as_it_is_written()
    {
        await Browser.SignIn();
        var clock = System.Diagnostics.Stopwatch.StartNew();

        using var response = await Browser.Stream("/agent/stream");
        using var reader = new StreamReader(await response.Content.ReadAsStreamAsync());
        var first = await reader.ReadLineAsync();
        var firstAt = clock.Elapsed;

        await Assert.That(first).IsEqualTo("data: first");
        await Assert.That(firstAt).IsLessThan(TimeSpan.FromSeconds(1.5));
        await Assert.That(await reader.ReadToEndAsync()).Contains("data: second");
    }

    [Test]
    public async Task Map_scans_are_closed_to_a_person_who_is_not_signed_in()
    {
        var read = await Browser.Get("/scans/index.json");

        await Assert.That(read.StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(Scans.Requests).IsEmpty();
    }

    [Test]
    public async Task A_signed_in_read_of_map_scans_is_passed_on_with_no_token_and_no_cookie()
    {
        await Browser.SignIn();

        var read = await Browser.Send(HttpMethod.Get, "/scans/index.json", authorization: "Bearer forged");

        await Assert.That(read.StatusCode).IsEqualTo(HttpStatusCode.OK);
        var seen = Scans.To("/index.json").Single();
        await Assert.That(seen.Header("Authorization")).IsNull();
        await Assert.That(seen.Header("Cookie")).IsNull();
    }

    [Test]
    [Arguments("PUT")]
    [Arguments("DELETE")]
    public async Task Map_scans_are_only_read(string method)
    {
        await Browser.SignIn();

        var write = await Browser.Send(new HttpMethod(method), "/scans/index.json");

        await Assert.That(write.IsSuccessStatusCode).IsFalse();
        await Assert.That(Scans.Requests).IsEmpty();
    }

    [Test]
    public async Task Pages_are_served_to_anyone_and_never_get_the_session_cookie()
    {
        await Browser.SignIn();

        var page = await Browser.Get("/");

        await Assert.That(await page.Content.ReadAsStringAsync()).Contains("<title>Lineage Studio</title>");
        await Assert.That(Frontend.To("/").Last().Header("Cookie")).IsNull();
    }

    [Test]
    public async Task A_service_that_does_not_answer_is_named_in_a_502()
    {
        await Browser.SignIn();
        await Store.Server.DisposeAsync();

        var read = await Browser.Get("/store/sections");

        await Assert.That(read.StatusCode).IsEqualTo(HttpStatusCode.BadGateway);
        await Assert.That(await read.Content.ReadAsStringAsync()).IsEqualTo("""{"error":"store did not answer"}""");
    }

    [Test]
    public async Task Health_answers_without_a_session()
    {
        var health = await Browser.Get("/healthz");

        await Assert.That(health.StatusCode).IsEqualTo(HttpStatusCode.OK);
    }

    [Test]
    public async Task Requests_are_logged_with_the_login_and_without_their_query()
    {
        await Browser.SignIn();

        await Browser.Get("/store/sections?network=secret-place");

        var line = Studio.Logs.Lines.Last(l => l.Contains("Path=/store/sections"));
        await Assert.That(line).Contains("login=rivera-test");
        await Assert.That(line).Contains("StatusCode=200");
        await Assert.That(Studio.Logs.All).DoesNotContain("secret-place");
    }
}

public sealed class NoAgentTests : StudioTest
{
    protected override void Adjust(Dictionary<string, string?> settings) => settings.Remove("Upstreams:Agent");

    [Test]
    public async Task Without_an_Agent_its_paths_say_it_is_not_set_up()
    {
        await Browser.SignIn();

        var ask = await Browser.Get("/agent/ok");

        await Assert.That(ask.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(await ask.Content.ReadAsStringAsync())
            .IsEqualTo("""{"error":"the Agent is not set up here"}""");
    }
}

public sealed class NoScansTests : StudioTest
{
    protected override void Adjust(Dictionary<string, string?> settings) => settings.Remove("Upstreams:Scans");

    [Test]
    public async Task Without_map_scans_their_paths_say_they_are_not_set_up_and_store_still_answers()
    {
        await Browser.SignIn();

        var scans = await Browser.Get("/scans/index.json");
        var sections = await Browser.Get("/store/sections");

        await Assert.That(scans.StatusCode).IsEqualTo(HttpStatusCode.NotFound);
        await Assert.That(await scans.Content.ReadAsStringAsync())
            .IsEqualTo("""{"error":"map scans are not set up here"}""");
        await Assert.That(sections.StatusCode).IsEqualTo(HttpStatusCode.OK);
    }
}
