using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Builder;

namespace Studio.Tests.Harness;

public sealed class FakeAgent
{
    sealed class Thread
    {
        public JsonArray Messages { get; set; } = [];
        public JsonObject? Cite { get; set; }
        public ConcurrentDictionary<string, Run> Runs { get; } = new();
        public bool Busy => Runs.Values.Any(run => run.Status == "running");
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
    public bool TakesNothingBack { get; set; }
    public Func<Task> BeforeTaking { get; set; } = () => Task.CompletedTask;

    public bool Has(Guid chat) => _threads.ContainsKey(chat.ToString());

    public JsonArray MessagesOf(Guid chat) => _threads[chat.ToString()].Messages;

    public JsonObject? CiteOf(Guid chat) => _threads[chat.ToString()].Cite;

    public void Forget() => _threads.Clear();

    public void ForgetAllButTheLast(Guid chat)
    {
        var thread = _threads[chat.ToString()];
        thread.Messages = [thread.Messages[^1]!.DeepClone()];
        thread.Cite = null;
    }

    public void Hold(Guid chat, params JsonNode[] messages) => _threads[chat.ToString()] = new Thread { Messages = [.. messages] };

    public void Finish(Guid turn, string words = "It is Unknown.", JsonObject? cite = null)
    {
        var (thread, run) = Find(turn);
        thread.Messages.Add(Reply(turn, words));
        if (cite is not null) thread.Cite = cite;
        run.Status = "success";
    }

    public void End(Guid turn, string status) => Find(turn).Run.Status = status;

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
            app.MapGet("/threads/{id}", (string id) => agent!.Read(id));
            app.MapDelete("/threads/{id}", (string id) =>
                agent!._threads.TryRemove(id, out _) ? Results.NoContent() : Results.NotFound());
            app.MapPost("/threads/{id}/commands", async (string id, JsonObject body) =>
            {
                await agent!.BeforeTaking();
                return agent.Take(id, body);
            });
            app.MapPost("/threads/{id}/state", () => Results.Json(new { }));
            app.MapGet("/threads/{id}/runs", (string id) => Results.Json(agent!._threads[id].Runs.Select(run => Shown(run.Key, run.Value))));
            app.MapGet("/threads/{id}/runs/{run}", (string id, string run) =>
                agent!._threads.TryGetValue(id, out var thread) && thread.Runs.TryGetValue(run, out var found)
                    ? Results.Json(Shown(run, found))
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
        var id = body["thread_id"]!.GetValue<string>();
        var thread = new Thread();
        if (!_threads.TryAdd(id, thread))
            return body["if_exists"]?.GetValue<string>() == "do_nothing" ? Results.Json(new { }) : Results.StatusCode(409);

        if (body["supersteps"] is JsonArray steps && !TakesNothingBack)
        {
            var values = steps[0]!["updates"]![0]!["values"]!;
            thread.Messages = values["messages"]!.DeepClone().AsArray();
            thread.Cite = values["cite"]?.DeepClone().AsObject();
        }

        return Results.Json(new { }, statusCode: 201);
    }

    IResult Read(string id) => _threads.TryGetValue(id, out var thread)
        ? Results.Json(new JsonObject
        {
            ["thread_id"] = id,
            ["status"] = thread.Busy ? "busy" : "idle",
            ["updated_at"] = "2026-12-01T10:00:00+00:00",
            ["values"] = new JsonObject { ["messages"] = thread.Messages.DeepClone(), ["cite"] = thread.Cite?.DeepClone() },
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

    static JsonObject Shown(string id, Run run) => new()
    {
        ["run_id"] = id,
        ["status"] = run.Status,
        ["kwargs"] = new JsonObject { ["input"] = new JsonObject { ["messages"] = new JsonArray(run.Message.DeepClone()) } },
    };
}
