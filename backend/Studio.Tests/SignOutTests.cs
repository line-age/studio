using System.Text;

namespace Studio.Tests;

public sealed class SignOutTests : StudioTest
{
    [Test]
    public async Task Sign_out_ends_the_session_and_asks_GitHub_to_revoke_the_token()
    {
        await Browser.SignIn();

        var signOut = await Browser.SignOut();

        await Assert.That(signOut.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        var revoke = GitHub.Api.To($"/applications/{FakeGitHub.ClientId}/token").Single();
        await Assert.That(revoke.Method).IsEqualTo("DELETE");
        var basic = Convert.ToBase64String(Encoding.UTF8.GetBytes($"{FakeGitHub.ClientId}:{FakeGitHub.ClientSecret}"));
        await Assert.That(revoke.Header("Authorization")).IsEqualTo($"Basic {basic}");
        await Assert.That(revoke.Body).IsEqualTo($$"""{"access_token":"{{GitHub.Token}}"}""");
        await Assert.That(Studio.Logs.All).Contains("signed out");
    }

    [Test]
    public async Task Sign_out_clears_the_session_cookie()
    {
        await Browser.SignIn();

        var signOut = await Browser.SignOut();

        var cleared = SignInTests.SetCookies(signOut).Single(c => c.StartsWith("studio_session="));
        await Assert.That(cleared).Contains("expires=Thu, 01 Jan 1970");
    }

    [Test]
    public async Task Sign_out_from_another_site_is_refused_and_the_session_stays()
    {
        await Browser.SignIn();

        var noHeader = await Browser.SignOut(fromStudio: false);
        var otherOrigin = await Browser.Send(HttpMethod.Post, "/auth/logout", origin: "https://evil.example");

        await Assert.That(noHeader.StatusCode).IsEqualTo(HttpStatusCode.Forbidden);
        await Assert.That(otherOrigin.StatusCode).IsEqualTo(HttpStatusCode.Forbidden);
        await Assert.That(await noHeader.Content.ReadAsStringAsync())
            .IsEqualTo("""{"error":"this request did not come from Studio"}""");
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.OK);
        await Assert.That(GitHub.Api.To("/applications")).IsEmpty();
    }

    [Test]
    [Arguments("/auth/logout/")]
    [Arguments("/AUTH/Logout/")]
    [Arguments("/auth/%6Cogout/")]
    public async Task Sign_out_from_another_site_is_refused_however_its_path_is_written(string path)
    {
        await Browser.SignIn();

        var signOut = await Browser.Send(HttpMethod.Post, path, origin: "https://evil.example");

        await Assert.That(signOut.StatusCode).IsEqualTo(HttpStatusCode.Forbidden);
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.OK);
    }

    [Test]
    public async Task Sign_out_still_ends_the_session_when_GitHub_refuses_to_revoke()
    {
        await Browser.SignIn();
        GitHub.RevokeStatus = StatusCodes.Status404NotFound;

        var signOut = await Browser.SignOut();

        await Assert.That(signOut.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(Studio.Logs.All).Contains("token not revoked: GitHub answered 404");
    }

    [Test]
    public async Task Sign_out_still_ends_the_session_when_GitHub_does_not_answer()
    {
        await Browser.SignIn();
        await GitHub.Api.DisposeAsync();

        var signOut = await Browser.SignOut();

        await Assert.That(signOut.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That(Studio.Logs.All).Contains("token not revoked: GitHub did not answer");
    }

    [Test]
    public async Task Sign_out_does_not_wait_long_for_a_slow_GitHub()
    {
        await Browser.SignIn();
        GitHub.RevokeDelay = TimeSpan.FromSeconds(10);
        var clock = System.Diagnostics.Stopwatch.StartNew();

        var signOut = await Browser.SignOut();

        await Assert.That(signOut.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That(clock.Elapsed).IsLessThan(TimeSpan.FromSeconds(5));
        await Assert.That(Studio.Logs.All).Contains("token not revoked: GitHub did not answer in time");
    }

    [Test]
    public async Task Sign_out_when_signed_out_answers_204_and_revokes_nothing()
    {
        var signOut = await Browser.SignOut();

        await Assert.That(signOut.StatusCode).IsEqualTo(HttpStatusCode.NoContent);
        await Assert.That(GitHub.Api.To("/applications")).IsEmpty();
    }
}
