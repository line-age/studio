using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Studio.Api.Common;

namespace Studio.Api.Services;

public enum AgentFailureKind
{
    NeverReached,
    Unknown,
}

public sealed record AgentFailure(AgentFailureKind Kind, string Reason);

public enum RunStatus
{
    Going,
    Succeeded,
    Stopped,
    Failed,
    Missing,
}

public sealed record AgentThread(bool Busy, DateTimeOffset UpdatedAt, IReadOnlyList<JsonElement> Messages, string? Cite);

public sealed record StartAnswer(int Status, string Body, Guid? RunId);

public sealed class AgentClient(HttpClient http)
{
    const string Graph = "agent";
    const string RestingNode = "generate_reply";

    static readonly TimeSpan LongestStart = TimeSpan.FromMinutes(10);
    static readonly TimeSpan LongestRead = TimeSpan.FromSeconds(15);

    public async Task<Result<StartAnswer, AgentFailure>> Start(Guid thread, string command, CancellationToken cancellationToken)
    {
        var sent = await Send(HttpMethod.Post, $"threads/{thread}/commands", command, cancellationToken, LongestStart);
        return sent.Match<Result<StartAnswer, AgentFailure>>(
            answer => Result.Ok(new StartAnswer((int)answer.Status, answer.Body, RunIdIn(answer.Body))),
            failure => Result.Err(failure));
    }

    public async Task<Result<AgentThread?, AgentFailure>> Thread(Guid thread, CancellationToken cancellationToken)
    {
        var sent = await Read($"threads/{thread}", cancellationToken);
        return sent.Match<Result<AgentThread?, AgentFailure>>(
            body => Result.Ok(body is { } json ? ThreadIn(json) : null),
            failure => Result.Err(failure));
    }

    public async Task<Result<RunStatus, AgentFailure>> Run(Guid thread, Guid run, CancellationToken cancellationToken)
    {
        var sent = await Read($"threads/{thread}/runs/{run}", cancellationToken);
        return sent.Match<Result<RunStatus, AgentFailure>>(
            body => Result.Ok(body is { } json ? StatusIn(json) : RunStatus.Missing),
            failure => Result.Err(failure));
    }

    public async Task<Result<Guid?, AgentFailure>> RunThatTook(Guid thread, Guid message, CancellationToken cancellationToken)
    {
        var sent = await Read($"threads/{thread}/runs?limit=100", cancellationToken);
        return sent.Match<Result<Guid?, AgentFailure>>(
            body => Result.Ok(body is { } json ? RunOf(json, message) : null),
            failure => Result.Err(failure));
    }

    public Task<Result<Done, AgentFailure>> CreateThread(Guid thread, CancellationToken cancellationToken) =>
        Post("threads", new JsonObject
        {
            ["thread_id"] = thread.ToString(),
            ["if_exists"] = "do_nothing",
            ["metadata"] = new JsonObject { ["graph_id"] = Graph },
        }, cancellationToken);

    public Task<Result<Done, AgentFailure>> CreateThread(Guid thread, JsonArray messages, string? cite,
        CancellationToken cancellationToken)
    {
        var values = new JsonObject { ["messages"] = messages };
        if (cite is not null) values["cite"] = JsonNode.Parse(cite);

        return Post("threads", new JsonObject
        {
            ["thread_id"] = thread.ToString(),
            ["metadata"] = new JsonObject { ["graph_id"] = Graph },
            ["supersteps"] = new JsonArray(new JsonObject
            {
                ["updates"] = new JsonArray(new JsonObject { ["values"] = values, ["as_node"] = RestingNode }),
            }),
        }, cancellationToken);
    }

    public async Task<Result<Done, AgentFailure>> Rest(Guid thread, CancellationToken cancellationToken)
    {
        var state = new JsonObject { ["values"] = new JsonObject { ["cite_job"] = null }, ["as_node"] = RestingNode };
        var sent = await Send(HttpMethod.Post, $"threads/{thread}/state", state.ToJsonString(), cancellationToken);
        return sent.Match<Result<Done, AgentFailure>>(
            answer => (int)answer.Status < 500 ? Result.Ok() : Result.Err(Unexpected(answer.Status)),
            failure => Result.Err(failure));
    }

    public Task<Result<Done, AgentFailure>> Cancel(Guid thread, Guid run, CancellationToken cancellationToken) =>
        SendAway(HttpMethod.Post, $"threads/{thread}/runs/{run}/cancel?wait=true", cancellationToken);

    public Task<Result<Done, AgentFailure>> DeleteThread(Guid thread, CancellationToken cancellationToken) =>
        SendAway(HttpMethod.Delete, $"threads/{thread}", cancellationToken);

    async Task<Result<Done, AgentFailure>> Post(string path, JsonObject body, CancellationToken cancellationToken)
    {
        var sent = await Send(HttpMethod.Post, path, body.ToJsonString(), cancellationToken);
        return sent.Match(answer => Accepted(answer), failure => Result.Err(failure));
    }

    async Task<Result<Done, AgentFailure>> SendAway(HttpMethod method, string path, CancellationToken cancellationToken)
    {
        var sent = await Send(method, path, null, cancellationToken);
        return sent.Match(
            answer => answer.Status is HttpStatusCode.NotFound or HttpStatusCode.Conflict ? Result.Ok() : Accepted(answer),
            failure => Result.Err(failure));
    }

    async Task<Result<JsonElement?, AgentFailure>> Read(string path, CancellationToken cancellationToken)
    {
        var sent = await Send(HttpMethod.Get, path, null, cancellationToken);
        return sent.Match<Result<JsonElement?, AgentFailure>>(
            answer => answer.Status switch
            {
                HttpStatusCode.OK => Result.Ok<JsonElement?>(JsonElement.Parse(answer.Body)),
                HttpStatusCode.NotFound => Result.Ok<JsonElement?>(null),
                _ => Result.Err(Unexpected(answer.Status)),
            },
            failure => Result.Err(failure));
    }

    async Task<Result<Sent, AgentFailure>> Send(HttpMethod method, string path, string? body,
        CancellationToken cancellationToken, TimeSpan? longest = null)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(longest ?? LongestRead);
        using var request = new HttpRequestMessage(method, path);
        if (body is not null) request.Content = new StringContent(body, Encoding.UTF8, "application/json");
        try
        {
            using var response = await http.SendAsync(request, limit.Token);
            return Result.Ok(new Sent(response.StatusCode, await response.Content.ReadAsStringAsync(limit.Token)));
        }
        catch (HttpRequestException failure)
        {
            var neverReached = failure.HttpRequestError is HttpRequestError.ConnectionError or HttpRequestError.NameResolutionError;
            return Result.Err(new AgentFailure(neverReached ? AgentFailureKind.NeverReached : AgentFailureKind.Unknown,
                "the Agent did not answer"));
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return Result.Err(new AgentFailure(AgentFailureKind.Unknown, "the Agent did not answer in time"));
        }
    }

    sealed record Sent(HttpStatusCode Status, string Body);

    static Result<Done, AgentFailure> Accepted(Sent answer) =>
        (int)answer.Status is >= 200 and < 300 ? Result.Ok() : Result.Err(Unexpected(answer.Status));

    static AgentFailure Unexpected(HttpStatusCode status) =>
        new(AgentFailureKind.Unknown, $"the Agent answered {(int)status}");

    static Guid? RunIdIn(string body)
    {
        try
        {
            return JsonNode.Parse(body)?["result"]?["run_id"]?.GetValue<string>() is { } id ? Guid.Parse(id) : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    static AgentThread ThreadIn(JsonElement thread)
    {
        var values = thread.TryGetProperty("values", out var kept) && kept.ValueKind == JsonValueKind.Object ? kept : default;
        return new AgentThread(
            thread.GetProperty("status").GetString() == "busy",
            thread.GetProperty("updated_at").GetDateTimeOffset(),
            Property(values, "messages") is { ValueKind: JsonValueKind.Array } messages ? [.. messages.EnumerateArray()] : [],
            Property(values, "cite") is { ValueKind: JsonValueKind.Object } cite ? cite.GetRawText() : null);
    }

    static JsonElement? Property(JsonElement from, string name) =>
        from.ValueKind == JsonValueKind.Object && from.TryGetProperty(name, out var found) ? found : null;

    static RunStatus StatusIn(JsonElement run) => run.GetProperty("status").GetString() switch
    {
        "pending" or "running" => RunStatus.Going,
        "success" => RunStatus.Succeeded,
        "interrupted" => RunStatus.Stopped,
        _ => RunStatus.Failed,
    };

    static Guid? RunOf(JsonElement runs, Guid message)
    {
        foreach (var run in runs.EnumerateArray())
            if (JsonNode.Parse(run.GetRawText())?["kwargs"]?["input"]?["messages"] is JsonArray taken
                && taken.Any(m => m?["id"]?.GetValue<string>() == message.ToString()))
                return run.GetProperty("run_id").GetGuid();
        return null;
    }
}
