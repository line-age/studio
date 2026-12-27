using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;

namespace Studio.Tests.Harness;

public sealed class FakeAgent
{
    sealed class Thread
    {
        public JsonArray Messages { get; set; } = [];
        public ConcurrentDictionary<string, Run> Runs { get; } = new();
        public string Status => Runs.Values.Any(run => run.Status == "running") ? "busy" : AtRest ? "idle" : "error";
        public bool AtRest { get; set; } = true;
    }

    sealed class Run
    {
        public required JsonNode Message { get; init; }
        public string Status { get; set; } = "running";
    }

    readonly ConcurrentDictionary<string, Thread> _threads = new();

    public required StandIn Server { get; init; }

    public bool Refuses { get; set; }
    public bool LosesTheAnswerToStart { get; set; }
    public bool RefusesTheQuestion { get; set; }
    public Func<Task> BeforeTaking { get; set; } = () => Task.CompletedTask;

    public bool Has(Guid chat) => _threads.ContainsKey(chat.ToString());

    public JsonArray MessagesOf(Guid chat) => _threads[chat.ToString()].Messages;

    public void Forget() => _threads.Clear();

    public void Hold(Guid chat, params JsonNode[] messages) => _threads[chat.ToString()] = new Thread { Messages = [.. messages] };

    public void Finish(Guid turn)
    {
        var (thread, run) = Find(turn);
        thread.Messages.Add(Reply(turn, "It is Unknown."));
        run.Status = "success";
    }

    public void Fail(Guid turn)
    {
        var (thread, run) = Find(turn);
        thread.AtRest = false;
        run.Status = "error";
    }

    public static JsonObject Reply(Guid turn, string words) =>
        new() { ["type"] = "ai", ["id"] = $"answer-{turn}", ["content"] = words };

    (Thread Thread, Run Run) Find(Guid turn) => _threads.Values
        .SelectMany(thread => thread.Runs.Values, (thread, run) => (thread, run))
        .Single(found => found.run.Message["id"]!.GetValue<string>() == turn.ToString());

    public static async Task<FakeAgent> Start()
    {
        FakeAgent? agent = null;
        var server = await StandIn.Start(app =>
        {
            app.Use(async (context, next) =>
            {
                if (agent!.Refuses) context.Response.StatusCode = StatusCodes.Status500InternalServerError;
                else await next(context);
            });
            app.MapPost("/threads", (JsonObject body) => agent!.Create(body));
            app.MapPost("/threads/search", (JsonObject body) => agent!.Search(body));
            app.MapGet("/threads/{id}", (string id) => agent!.Read(id));
            app.MapDelete("/threads/{id}", (string id) =>
                agent!._threads.TryRemove(id, out _) ? Results.NoContent() : Results.NotFound());
            app.MapPost("/threads/{id}/commands", async (string id, JsonObject body) =>
            {
                await agent!.BeforeTaking();
                return agent.Take(id, body);
            });
            app.MapPost("/threads/{id}/state", (string id) =>
            {
                agent!._threads[id].AtRest = true;
                return Results.Json(new { });
            });
            app.MapGet("/threads/{id}/runs", (string id) => agent!._threads.TryGetValue(id, out var thread)
                ? Results.Json(thread.Runs.Select(run => new { run_id = run.Key, status = run.Value.Status }))
                : Results.NotFound());
            app.MapPost("/threads/{id}/runs/{run}/cancel", (string id, string run) =>
            {
                agent!._threads[id].Runs[run].Status = "interrupted";
                return Results.NoContent();
            });
            app.MapPost("/threads/{id}/stream/events", async (HttpContext context) =>
            {
                context.Response.ContentType = "text/event-stream";
                await context.Response.WriteAsync("data: first\n\n");
                await context.Response.Body.FlushAsync();
                await Task.Delay(TimeSpan.FromSeconds(2));
                await context.Response.WriteAsync("data: second\n\n");
            });
            app.Map("/{**rest}", Echo.Answer);
        });
        agent = new FakeAgent { Server = server };
        return agent;
    }

    IResult Create(JsonObject body)
    {
        var id = body["thread_id"]?.GetValue<string>() ?? Guid.NewGuid().ToString();
        return _threads.TryAdd(id, new Thread()) || body["if_exists"]?.GetValue<string>() == "do_nothing"
            ? Results.Json(new { thread_id = id })
            : Results.StatusCode(409);
    }

    IResult Search(JsonObject body) => Results.Json(body["ids"]!.AsArray().Select(id => id!.GetValue<string>())
        .Where(id => _threads.TryGetValue(id, out var thread) && thread.Status == body["status"]!.GetValue<string>())
        .Select(id => new { thread_id = id }));

    IResult Read(string id) => _threads.TryGetValue(id, out var thread)
        ? Results.Json(new JsonObject
        {
            ["thread_id"] = id,
            ["status"] = thread.Status,
            ["updated_at"] = "2026-12-01T10:00:00+00:00",
            ["values"] = new JsonObject { ["messages"] = thread.Messages.DeepClone() },
        })
        : Results.NotFound();

    IResult Take(string id, JsonObject body)
    {
        if (RefusesTheQuestion) return Results.Json(new { type = "error", id = 1, error = "invalid_argument" });

        var message = body["params"]!["input"]!["messages"]![0]!.DeepClone();
        var thread = _threads.GetOrAdd(id, _ => new Thread());
        thread.Messages.Add(message.DeepClone());
        var run = Guid.NewGuid().ToString();
        thread.Runs[run] = new Run { Message = message };
        return LosesTheAnswerToStart
            ? Results.Text("the gateway gave up", statusCode: 502)
            : Results.Json(new { type = "success", id = 1, result = new { run_id = run } });
    }
}
