using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Studio.Tests.Harness;

public sealed class FakeStore
{
    public required StandIn Server { get; init; }

    public int MeStatus { get; set; } = StatusCodes.Status200OK;
    public object MeBody { get; set; } = new { kind = "person", name = "Ana Rivera (store)" };
    public string? MeRaw { get; set; }

    public static async Task<FakeStore> Start()
    {
        FakeStore? store = null;
        var server = await StandIn.Start(app =>
        {
            app.MapGet("/me", () => store!.MeRaw is { } raw
                ? Results.Content(raw, "text/html", statusCode: store.MeStatus)
                : Results.Json(store.MeBody, statusCode: store.MeStatus));
            app.MapPost("/refused", () => Results.Json(new { detail = "store says no" }, statusCode: 422));
            app.Map("/{**rest}", Echo.Answer);
        });
        store = new FakeStore { Server = server };
        return store;
    }
}

public static class Echo
{
    public static IResult Answer(HttpContext context) => Results.Json(new
    {
        method = context.Request.Method,
        path = context.Request.Path.Value,
    });

    public static async Task<StandIn> Start(string page)
    {
        return await StandIn.Start(app =>
        {
            app.MapGet("/stream", async (HttpContext context) =>
            {
                context.Response.ContentType = "text/event-stream";
                await context.Response.WriteAsync("data: first\n\n");
                await context.Response.Body.FlushAsync();
                await Task.Delay(TimeSpan.FromSeconds(2));
                await context.Response.WriteAsync("data: second\n\n");
            });
            app.Map("/{**rest}", (HttpContext context) =>
                context.Request.Path == "/" ? Results.Content(page, "text/html") : Answer(context));
        });
    }
}
