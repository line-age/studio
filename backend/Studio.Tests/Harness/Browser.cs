using System.Net;

namespace Studio.Tests.Harness;

public sealed class Browser(StudioHost studio) : IDisposable
{
    readonly HttpClient _studio = new(new HttpClientHandler
    {
        AllowAutoRedirect = false,
        CookieContainer = new CookieContainer(),
    })
    {
        BaseAddress = studio.Address,
    };

    readonly HttpClient _outside = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });

    public HttpResponseMessage? LastCallback { get; private set; }

    public Task<HttpResponseMessage> Get(string path) => _studio.GetAsync(path);

    public Task<HttpResponseMessage> Stream(string path) =>
        _studio.GetAsync(path, HttpCompletionOption.ResponseHeadersRead);

    public Task<HttpResponseMessage> Send(HttpMethod method, string path, bool fromStudio = true,
        string? origin = null, HttpContent? content = null, string? authorization = null)
    {
        var request = new HttpRequestMessage(method, path) { Content = content };
        if (fromStudio)
        {
            request.Headers.Add("X-Studio", "1");
            request.Headers.Add("Origin", origin ?? StudioHost.PublicUrl);
        }

        if (authorization is not null) request.Headers.TryAddWithoutValidation("Authorization", authorization);
        return _studio.SendAsync(request);
    }

    public Task<HttpResponseMessage> SignOut(bool fromStudio = true) =>
        Send(HttpMethod.Post, "/auth/logout", fromStudio);

    public async Task<Uri> GoToGitHub(string path = "/auth/login?next=/")
    {
        var login = await _studio.GetAsync(path);
        await ExpectRedirect(login);
        return login.Headers.Location!;
    }

    public async Task<string> ReturnFromGitHub(Uri authorize)
    {
        var github = await _outside.GetAsync(authorize);
        await ExpectRedirect(github);
        return await Callback(github.Headers.Location!);
    }

    public async Task<string> Callback(Uri callback)
    {
        LastCallback = await _studio.GetAsync(callback.PathAndQuery);
        await ExpectRedirect(LastCallback);
        return LastCallback.Headers.Location!.OriginalString;
    }

    public async Task<string> SignIn(string next = "/") =>
        await ReturnFromGitHub(await GoToGitHub($"/auth/login?next={Uri.EscapeDataString(next)}"));

    static async Task ExpectRedirect(HttpResponseMessage response)
    {
        if (response.StatusCode != HttpStatusCode.Found)
            throw new InvalidOperationException(
                $"expected a redirect, got {(int)response.StatusCode}: {await response.Content.ReadAsStringAsync()}");
    }

    public void Dispose()
    {
        _studio.Dispose();
        _outside.Dispose();
    }
}
