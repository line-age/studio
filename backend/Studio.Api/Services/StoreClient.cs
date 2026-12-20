using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Studio.Api.Common;

namespace Studio.Api.Services;

public sealed record StorePerson(string Name);

public enum StoreRefusalKind
{
    NotInTeam,
    Failed,
}

public sealed record StoreRefusal(StoreRefusalKind Kind, string Reason);

public sealed class StoreClient(HttpClient http)
{
    sealed record MeAnswer(string? Kind, string? Name);

    public async Task<Result<StorePerson, StoreRefusal>> WhoIs(string token, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, "me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));

        try
        {
            using var response = await http.SendAsync(request, cancellationToken);
            return response.StatusCode switch
            {
                HttpStatusCode.OK => await ReadPerson(response, cancellationToken),
                HttpStatusCode.Forbidden => Result.Err(new StoreRefusal(StoreRefusalKind.NotInTeam, "not in an allowed team")),
                _ => Result.Err(Failed($"store answered {(int)response.StatusCode}")),
            };
        }
        catch (HttpRequestException)
        {
            return Result.Err(Failed("store did not answer"));
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return Result.Err(Failed("store did not answer in time"));
        }
    }

    static async Task<Result<StorePerson, StoreRefusal>> ReadPerson(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        MeAnswer? answer;
        try
        {
            answer = await response.Content.ReadFromJsonAsync<MeAnswer>(JsonSerializerOptions.Web, cancellationToken);
        }
        catch (JsonException)
        {
            return Result.Err(Failed("store's answer was unreadable"));
        }

        if (answer?.Kind != "person")
            return Result.Err(Failed($"the token is a {answer?.Kind ?? "nothing"}, not a person"));

        return Result.Ok(new StorePerson(answer.Name ?? ""));
    }

    static StoreRefusal Failed(string reason) => new(StoreRefusalKind.Failed, reason);
}
