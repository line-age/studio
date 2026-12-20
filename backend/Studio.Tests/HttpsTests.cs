namespace Studio.Tests;

public sealed class HttpsTests : StudioTest
{
    protected override void Adjust(Dictionary<string, string?> settings) =>
        settings["Studio:PublicUrl"] = "https://studio.example.org";

    [Test]
    public async Task On_https_the_callback_is_the_public_address_and_every_cookie_is_secure()
    {
        var login = await Browser.Get("/auth/login?next=/");

        await Assert.That(login.Headers.Location!.Query)
            .Contains(Uri.EscapeDataString("https://studio.example.org/auth/callback"));
        var cookie = SignInTests.SetCookies(login).Single(c => c.StartsWith("studio_sign_in"));
        await Assert.That(cookie.ToLowerInvariant()).Contains("secure");
        await Assert.That(cookie.ToLowerInvariant()).Contains("samesite=lax");
        await Assert.That(cookie.ToLowerInvariant()).Contains("httponly");
    }
}
