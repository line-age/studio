using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Studio.Tests.Harness;

public sealed class StudioHost(IReadOnlyDictionary<string, string?> settings, TimeProvider? time = null)
    : WebApplicationFactory<Program>
{
    public const string PublicUrl = "http://localhost";

    public CapturedLogs Logs { get; } = new();

    public Uri Address { get; private set; } = null!;

    public void StartOnKestrel()
    {
        UseKestrel(0);
        StartServer();
        Address = new Uri(Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses
            .First().Replace("127.0.0.1", "localhost").Replace("[::1]", "localhost"));
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Test");
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(settings));
        builder.ConfigureLogging(logging =>
        {
            logging.AddProvider(Logs);
            logging.SetMinimumLevel(LogLevel.Trace);
        });
        if (time is not null)
            builder.ConfigureTestServices(services => services.AddSingleton(time));
    }

    public static Dictionary<string, string?> Settings(FakeGitHub github, FakeStore store, StandIn? agent,
        StandIn scans, StandIn frontend, string database) => new()
        {
            ["Studio:PublicUrl"] = PublicUrl,
            ["GitHub:ClientId"] = FakeGitHub.ClientId,
            ["GitHub:ClientSecret"] = FakeGitHub.ClientSecret,
            ["GitHub:Url"] = github.Web.Url,
            ["GitHub:ApiUrl"] = github.Api.Url,
            ["GitHub:RevokeTimeoutSeconds"] = "1",
            ["Upstreams:Store"] = store.Server.Url,
            ["Upstreams:Frontend"] = frontend.Url,
            ["Upstreams:Agent"] = agent?.Url,
            ["Upstreams:Scans"] = scans.Url,
            ["Database:ConnectionString"] = database,
            ["DataProtection:Path"] = Directory.CreateTempSubdirectory("studio-keys-").FullName,
        };
}
