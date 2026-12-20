using Microsoft.Extensions.Time.Testing;

namespace Studio.Tests;

public sealed class SessionLifetimeTests : StudioTest
{
    readonly FakeTimeProvider _time = new(DateTimeOffset.UtcNow);

    protected override TimeProvider Time => _time;

    [Test]
    public async Task A_session_lasts_seven_days_from_sign_in_however_much_it_is_used()
    {
        await Browser.SignIn();

        _time.Advance(TimeSpan.FromDays(6));
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.OK);
        await Assert.That((await Browser.Get("/store/sections")).StatusCode).IsEqualTo(HttpStatusCode.OK);

        _time.Advance(TimeSpan.FromDays(1) - TimeSpan.FromMinutes(1));
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.OK);

        _time.Advance(TimeSpan.FromMinutes(2));
        await Assert.That((await Browser.Get("/auth/me")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
        await Assert.That((await Browser.Get("/store/sections")).StatusCode).IsEqualTo(HttpStatusCode.Unauthorized);
    }
}
