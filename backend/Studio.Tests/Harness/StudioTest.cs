namespace Studio.Tests.Harness;

public abstract class StudioTest
{
    protected FakeGitHub GitHub { get; private set; } = null!;
    protected FakeStore Store { get; private set; } = null!;
    protected StandIn Agent { get; private set; } = null!;
    protected StandIn Scans { get; private set; } = null!;
    protected StandIn Frontend { get; private set; } = null!;
    protected StudioHost Studio { get; private set; } = null!;
    protected Browser Browser { get; private set; } = null!;

    protected virtual TimeProvider? Time => null;

    protected virtual void Adjust(Dictionary<string, string?> settings)
    {
    }

    [Before(Test)]
    public async Task StartWorld()
    {
        GitHub = await FakeGitHub.Start();
        Store = await FakeStore.Start();
        Agent = await Echo.Start("<title>Agent</title>");
        Scans = await Echo.Start("<title>Scans</title>");
        Frontend = await Echo.Start("<title>Lineage Studio</title>");
        var settings = StudioHost.Settings(GitHub, Store, Agent, Scans, Frontend);
        Adjust(settings);
        Studio = new StudioHost(settings, Time);
        Studio.StartOnKestrel();
        Browser = new Browser(Studio);
    }

    [After(Test)]
    public async Task StopWorld()
    {
        Browser.Dispose();
        await Studio.DisposeAsync();
        await GitHub.Web.DisposeAsync();
        await GitHub.Api.DisposeAsync();
        await Store.Server.DisposeAsync();
        await Agent.DisposeAsync();
        await Scans.DisposeAsync();
        await Frontend.DisposeAsync();
    }
}
