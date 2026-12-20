using System.Net;
using System.Net.Http.Headers;
using System.Text;
using Microsoft.Extensions.Options;
using Studio.Api.Common;
using Studio.Api.Config;

namespace Studio.Api.Services;

public sealed class GitHubClient(HttpClient http, IOptions<GitHubConfig> config)
{
    public async Task<Result<Done, string>> Revoke(string token, CancellationToken cancellationToken)
    {
        var github = config.Value;
        using var request = new HttpRequestMessage(HttpMethod.Delete,
            $"applications/{Uri.EscapeDataString(github.ClientId)}/token");
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic",
            Convert.ToBase64String(Encoding.UTF8.GetBytes($"{github.ClientId}:{github.ClientSecret}")));
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        request.Content = JsonContent.Create(new { access_token = token });

        try
        {
            using var response = await http.SendAsync(request, cancellationToken);
            return response.StatusCode == HttpStatusCode.NoContent
                ? Result.Ok()
                : Result.Err($"GitHub answered {(int)response.StatusCode}");
        }
        catch (HttpRequestException)
        {
            return Result.Err("GitHub did not answer");
        }
        catch (OperationCanceledException)
        {
            return Result.Err("GitHub did not answer in time");
        }
    }
}
