namespace Studio.Tests;

public sealed class SettingsTests : StudioTest
{
    async Task<string> StartWith(Action<Dictionary<string, string?>> change)
    {
        var settings = StudioHost.Settings(GitHub, Store, Agent.Server, Scans, Frontend, Database);
        change(settings);
        await using var host = new StudioHost(settings);
        try
        {
            host.CreateClient();
            return "";
        }
        catch (Exception refused)
        {
            return refused.ToString();
        }
    }

    [Test]
    public async Task The_backend_does_not_start_with_settings_missing_and_names_each_one()
    {
        var refused = await StartWith(s =>
        {
            s["GitHub:ClientSecret"] = null;
            s["Upstreams:Store"] = null;
            s["DataProtection:Path"] = null;
        });

        await Assert.That(refused).Contains("ClientSecret");
        await Assert.That(refused).Contains("Store");
        await Assert.That(refused).Contains("Path");
    }

    [Test]
    [Arguments("http://studio.example.org", "must be https")]
    [Arguments("https://studio.example.org/app", "must be an origin only")]
    [Arguments("https://studio.example.org/?x=1", "must be an origin only")]
    [Arguments("not a url", "PublicUrl")]
    public async Task The_backend_does_not_start_with_a_public_address_it_cannot_use(string url, string says)
    {
        var refused = await StartWith(s => s["Studio:PublicUrl"] = url);

        await Assert.That(refused).Contains(says);
    }

    [Test]
    public async Task The_backend_does_not_start_with_a_client_id_that_could_change_a_GitHub_path()
    {
        var refused = await StartWith(s => s["GitHub:ClientId"] = "abc/../x");

        await Assert.That(refused).Contains("ClientId");
    }

    [Test]
    public async Task The_backend_starts_on_http_for_this_machine_only()
    {
        await Assert.That(await StartWith(s => s["Studio:PublicUrl"] = "http://127.0.0.1:47191")).IsEmpty();
    }
}
