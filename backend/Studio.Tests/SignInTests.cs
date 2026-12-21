using Microsoft.AspNetCore.WebUtilities;

namespace Studio.Tests;

public sealed class SignInTests : StudioTest
{
    [Test]
    public async Task Login_sends_the_person_to_GitHub_with_PKCE_the_team_scope_and_the_public_callback()
    {
        var authorize = await Browser.GoToGitHub();
        var query = QueryHelpers.ParseQuery(authorize.Query);

        await Assert.That(authorize.GetLeftPart(UriPartial.Path)).IsEqualTo($"{GitHub.Web.Url}/login/oauth/authorize");
        await Assert.That(query["client_id"].ToString()).IsEqualTo(FakeGitHub.ClientId);
        await Assert.That(query["redirect_uri"].ToString()).IsEqualTo("http://localhost/auth/callback");
        await Assert.That(query["scope"].ToString()).IsEqualTo("read:org");
        await Assert.That(query["code_challenge_method"].ToString()).IsEqualTo("S256");
        await Assert.That(query["code_challenge"].ToString().Length).IsGreaterThanOrEqualTo(43);
        await Assert.That(query["state"].ToString()).IsNotEmpty();
        await Assert.That(query.ContainsKey("prompt")).IsFalse();
    }

    [Test]
    public async Task Account_choose_asks_GitHub_for_its_account_picker()
    {
        var authorize = await Browser.GoToGitHub("/auth/login?next=/&account=choose");

        await Assert.That(QueryHelpers.ParseQuery(authorize.Query)["prompt"].ToString()).IsEqualTo("select_account");
    }

    [Test]
    public async Task Signing_in_brings_the_person_back_to_the_view_they_left()
    {
        var landed = await Browser.SignIn("/?net=gas&sel=S-1");

        await Assert.That(landed).IsEqualTo("/?net=gas&sel=S-1");
        var me = await Browser.Get("/auth/me");
        await Assert.That(me.StatusCode).IsEqualTo(HttpStatusCode.OK);
        await Assert.That(await me.Content.ReadAsStringAsync())
            .IsEqualTo("""{"name":"Ana Rivera","login":"rivera-test"}""");
    }

    [Test]
    public async Task The_name_shown_is_GitHubs_even_when_store_has_another()
    {
        Store.MeBody = new { kind = "person", name = "Local developer" };
        await Browser.SignIn();

        var me = await Browser.Get("/auth/me");

        await Assert.That(await me.Content.ReadAsStringAsync()).Contains("\"name\":\"Ana Rivera\"");
    }

    [Test]
    public async Task The_name_shown_is_stores_when_GitHub_has_none()
    {
        GitHub.Name = null;
        await Browser.SignIn();

        var me = await Browser.Get("/auth/me");

        await Assert.That(await me.Content.ReadAsStringAsync()).Contains("\"name\":\"Ana Rivera (store)\"");
    }

    [Test]
    public async Task The_name_shown_is_the_login_when_neither_store_nor_GitHub_has_one()
    {
        Store.MeBody = new { kind = "person" };
        GitHub.Name = null;
        await Browser.SignIn();

        var me = await Browser.Get("/auth/me");

        await Assert.That(await me.Content.ReadAsStringAsync()).Contains("\"name\":\"rivera-test\"");
    }

    [Test]
    public async Task Store_asking_who_this_is_gets_the_persons_token()
    {
        await Browser.SignIn();

        var asked = Store.Server.To("/me").Single();

        await Assert.That(asked.Header("Authorization")).IsEqualTo($"Bearer {GitHub.Token}");
    }

    [Test]
    public async Task A_person_store_refuses_goes_back_with_not_in_team_and_no_session()
    {
        Store.MeStatus = StatusCodes.Status403Forbidden;
        Store.MeBody = new { detail = "not in a team" };

        var landed = await Browser.SignIn("/?net=gas");

        await Assert.That(landed).IsEqualTo("/?net=gas&sign_in=not_in_team&login=rivera-test");
        await Assert.That(SetCookies(Browser.LastCallback!)).DoesNotContain("studio_session=");
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
    }

    [Test]
    [Arguments(StatusCodes.Status500InternalServerError, "person")]
    [Arguments(StatusCodes.Status401Unauthorized, "person")]
    [Arguments(StatusCodes.Status200OK, "pipeline")]
    public async Task Any_other_answer_from_store_ends_in_failed_and_no_session(int status, string kind)
    {
        Store.MeStatus = status;
        Store.MeBody = new { kind, name = "x" };

        var landed = await Browser.SignIn("/?net=gas");

        await Assert.That(landed).IsEqualTo("/?net=gas&sign_in=failed");
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
    }

    [Test]
    public async Task An_answer_from_store_that_is_not_JSON_ends_in_failed()
    {
        Store.MeRaw = "<html>a proxy's error page</html>";

        await Assert.That(await Browser.SignIn()).IsEqualTo("/?sign_in=failed");
        await Assert.That(Studio.Logs.All).Contains("store's answer was unreadable");
    }

    [Test]
    public async Task Store_not_answering_ends_in_failed()
    {
        await Store.Server.DisposeAsync();

        var landed = await Browser.SignIn();

        await Assert.That(landed).IsEqualTo("/?sign_in=failed");
    }

    [Test]
    public async Task GitHub_refusing_the_code_ends_in_failed()
    {
        GitHub.TokenError = "bad_verification_code";

        await Assert.That(await Browser.SignIn("/?net=gas")).IsEqualTo("/?net=gas&sign_in=failed");
        await Assert.That(Store.Server.To("/me")).IsEmpty();
    }

    [Test]
    public async Task GitHub_failing_to_say_who_signed_in_ends_in_failed()
    {
        GitHub.UserFails = true;

        await Assert.That(await Browser.SignIn()).IsEqualTo("/?sign_in=failed");
    }

    [Test]
    public async Task Cancel_on_GitHubs_page_comes_back_with_nothing_added()
    {
        GitHub.AuthorizeError = "access_denied";

        await Assert.That(await Browser.SignIn("/?net=gas")).IsEqualTo("/?net=gas");
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
    }

    [Test]
    public async Task Any_other_error_from_GitHub_ends_in_failed()
    {
        GitHub.AuthorizeError = "application_suspended";

        await Assert.That(await Browser.SignIn("/?net=gas")).IsEqualTo("/?net=gas&sign_in=failed");
    }

    [Test]
    public async Task A_changed_state_ends_in_failed_and_no_session()
    {
        var authorize = await Browser.GoToGitHub();
        var tampered = new UriBuilder(authorize)
        {
            Query = authorize.Query.Replace("state=", "state=x"),
        }.Uri;

        var landed = await Browser.ReturnFromGitHub(tampered);

        await Assert.That(landed).IsEqualTo("/?sign_in=failed");
        await Assert.That(Store.Server.To("/me")).IsEmpty();
    }

    [Test]
    public async Task A_callback_in_a_browser_that_did_not_start_the_sign_in_ends_in_failed()
    {
        var authorize = await Browser.GoToGitHub("/auth/login?next=/%3Fnet%3Dgas");
        using var outside = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false });
        var callback = (await outside.GetAsync(authorize)).Headers.Location!;
        using var other = new Browser(Studio);

        var landed = await other.Callback(callback);

        await Assert.That(landed).IsEqualTo("/?net=gas&sign_in=failed");
        await Assert.That(Store.Server.To("/me")).IsEmpty();
    }

    [Test]
    [Arguments("https://evil.example/")]
    [Arguments("//evil.example/")]
    [Arguments("/\\evil.example/")]
    [Arguments("/a\r\nSet-Cookie: x=y")]
    [Arguments("/a\tb")]
    [Arguments("/%zz")]
    [Arguments("")]
    [Arguments("evil")]
    public async Task A_next_that_is_not_a_path_on_Studio_becomes_the_home(string next)
    {
        await Assert.That(await Browser.SignIn(next)).IsEqualTo("/");
    }

    [Test]
    public async Task A_sign_in_outcome_replaces_an_old_one_and_keeps_the_rest_of_the_view()
    {
        Store.MeStatus = StatusCodes.Status403Forbidden;

        var landed = await Browser.SignIn("/?net=gas&sign_in=failed#map");

        await Assert.That(landed).IsEqualTo("/?net=gas&sign_in=not_in_team&login=rivera-test#map");
    }

    [Test]
    public async Task The_session_cookie_cannot_be_read_by_the_page_and_lasts_seven_days()
    {
        await Browser.SignIn();

        var cookie = SetCookies(Browser.LastCallback!).Single(c => c.StartsWith("studio_session="));
        var attributes = cookie.ToLowerInvariant();

        await Assert.That(attributes).Contains("httponly");
        await Assert.That(attributes).Contains("samesite=lax");
        await Assert.That(attributes).Contains("path=/");
        await Assert.That(attributes).DoesNotContain("secure");
        var expires = DateTimeOffset.Parse(cookie.Split("expires=", StringSplitOptions.None)[1].Split(';')[0]);
        await Assert.That(expires - DateTimeOffset.UtcNow).IsBetween(TimeSpan.FromDays(6.99), TimeSpan.FromDays(7.01));
    }

    [Test]
    public async Task The_token_is_never_written_to_a_log_or_readable_in_a_cookie()
    {
        await Browser.SignIn();
        await Browser.Send(HttpMethod.Get, "/store/sections");
        await Browser.SignOut();

        await Assert.That(Studio.Logs.All).DoesNotContain(GitHub.Token);
        await Assert.That(Studio.Logs.All).Contains("signed in");
        var cookies = string.Join(';', SetCookies(Browser.LastCallback!));
        await Assert.That(cookies).DoesNotContain(GitHub.Token);
        await Assert.That(Base64Decoded(cookies)).DoesNotContain(GitHub.Token);
    }

    [Test]
    public async Task Me_without_a_session_is_401()
    {
        var me = await Browser.Get("/auth/me");

        await Assert.That(me.StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(await me.Content.ReadAsStringAsync()).IsEqualTo("""{"error":"sign in to Studio"}""");
    }

    internal static List<string> SetCookies(HttpResponseMessage response) =>
        response.Headers.TryGetValues("Set-Cookie", out var values) ? values.ToList() : [];

    static string Base64Decoded(string text)
    {
        var decoded = new System.Text.StringBuilder();
        foreach (var part in text.Split(';', '=', ' '))
        {
            try
            {
                decoded.Append(System.Text.Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(part)));
            }
            catch (FormatException)
            {
            }
        }

        return decoded.ToString();
    }
}
