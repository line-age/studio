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

public sealed record AgentThread(string Status, DateTimeOffset UpdatedAt, IReadOnlyList<JsonElement> Messages);

public sealed record StartAnswer(int Status, string Body, Guid? RunId);

public sealed class AgentClient(HttpClient http)
{
    const string Graph = "agent";
    const string RestingNode = "generate_reply";
    const int MostListed = 1000;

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

    public async Task<Result<IReadOnlySet<Guid>, AgentFailure>> BusyAmong(IEnumerable<Guid> threads, CancellationToken cancellationToken)
    {
        var search = new JsonObject
        {
            ["ids"] = new JsonArray([.. threads.Select(id => JsonValue.Create(id.ToString()))]),
            ["status"] = "busy",
            ["select"] = new JsonArray("thread_id"),
            ["limit"] = MostListed,
        };
        var sent = await Send(HttpMethod.Post, "threads/search", search.ToJsonString(), cancellationToken);
        return sent.Match<Result<IReadOnlySet<Guid>, AgentFailure>>(
            answer => answer.Status == HttpStatusCode.OK
                ? Result.Ok<IReadOnlySet<Guid>>(IdsIn(JsonElement.Parse(answer.Body), "thread_id").ToHashSet())
                : Result.Err(Unexpected(answer.Status)),
            failure => Result.Err(failure));
    }

    public async Task<Result<IReadOnlyList<Guid>, AgentFailure>> Going(Guid thread, CancellationToken cancellationToken)
    {
        var sent = await Read($"threads/{thread}/runs?limit={MostListed}&select=run_id&select=status", cancellationToken);
        return sent.Match<Result<IReadOnlyList<Guid>, AgentFailure>>(
            body => Result.Ok<IReadOnlyList<Guid>>(body is { } runs
                ? [.. IdsIn(runs, "run_id", run => run.GetProperty("status").GetString() is "pending" or "running")]
                : []),
            failure => Result.Err(failure));
    }

    public async Task<Result<Guid, AgentFailure>> NewThread(CancellationToken cancellationToken)
    {
        var sent = await Send(HttpMethod.Post, "threads", Described().ToJsonString(), cancellationToken);
        return sent.Match<Result<Guid, AgentFailure>>(
            answer => (int)answer.Status is >= 200 and < 300
                ? Result.Ok(JsonElement.Parse(answer.Body).GetProperty("thread_id").GetGuid())
                : Result.Err(Unexpected(answer.Status)),
            failure => Result.Err(failure));
    }

    public async Task<Result<Done, AgentFailure>> RemakeThread(Guid thread, CancellationToken cancellationToken)
    {
        var body = Described();
        body["thread_id"] = thread.ToString();
        body["if_exists"] = "do_nothing";
        var sent = await Send(HttpMethod.Post, "threads", body.ToJsonString(), cancellationToken);
        return sent.Match(answer => Accepted(answer), failure => Result.Err(failure));
    }

    static JsonObject Described() => new() { ["metadata"] = new JsonObject { ["graph_id"] = Graph } };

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
            thread.GetProperty("status").GetString()!,
            thread.GetProperty("updated_at").GetDateTimeOffset(),
            Property(values, "messages") is { ValueKind: JsonValueKind.Array } messages ? [.. messages.EnumerateArray()] : []);
    }

    static JsonElement? Property(JsonElement from, string name) =>
        from.ValueKind == JsonValueKind.Object && from.TryGetProperty(name, out var found) ? found : null;

    static IEnumerable<Guid> IdsIn(JsonElement list, string name, Func<JsonElement, bool>? wanted = null) =>
        list.EnumerateArray().Where(wanted ?? (_ => true)).Select(item => item.GetProperty(name).GetGuid());
}
