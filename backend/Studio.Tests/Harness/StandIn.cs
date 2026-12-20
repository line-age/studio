using System.Collections.Concurrent;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;

namespace Studio.Tests.Harness;

public sealed class StandIn : IAsyncDisposable
{
    WebApplication? _app;

    public string Url { get; private set; } = "";

    public ConcurrentQueue<Recorded> Requests { get; } = new();

    public IEnumerable<Recorded> To(string pathStart) => Requests.Where(r => r.Target.StartsWith(pathStart));

    public static async Task<StandIn> Start(Action<WebApplication> routes)
    {
        var standIn = new StandIn();
        var builder = WebApplication.CreateSlimBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.SetMinimumLevel(LogLevel.Error);
        var app = builder.Build();
        app.Use(async (context, next) =>
        {
            context.Request.EnableBuffering();
            standIn.Requests.Enqueue(await Recorded.From(context));
            context.Request.Body.Position = 0;
            await next(context);
        });
        routes(app);
        await app.StartAsync();
        standIn._app = app;
        standIn.Url = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
        return standIn;
    }

    public async ValueTask DisposeAsync()
    {
        if (_app is not null) await _app.DisposeAsync();
    }
}
