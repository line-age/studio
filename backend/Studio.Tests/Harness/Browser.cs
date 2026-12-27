using System.Net;

namespace Studio.Tests.Harness;

public sealed class Browser : IDisposable
{
    readonly CookieContainer _cookies = new();
    readonly HttpClient _studio;

    public Browser(StudioHost studio) => _studio = new HttpClient(new HttpClientHandler
    {
        AllowAutoRedirect = false,
        CookieContainer = _cookies,
    })
    {
        BaseAddress = studio.Address,
    };

    readonly HttpClient _outside = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });

    public HttpResponseMessage? LastCallback { get; private set; }

    public Task<HttpResponseMessage> Get(string path) => _studio.GetAsync(path);

    public Task<HttpResponseMessage> Stream(HttpMethod method, string path) =>
        _studio.SendAsync(FromStudio(new HttpRequestMessage(method, path)), HttpCompletionOption.ResponseHeadersRead);

    static HttpRequestMessage FromStudio(HttpRequestMessage request, string? origin = null)
    {
        request.Headers.Add("X-Studio", "1");
        request.Headers.Add("Origin", origin ?? StudioHost.PublicUrl);
        return request;
    }

    public Task<HttpResponseMessage> Send(HttpMethod method, string path, bool fromStudio = true,
        string? origin = null, HttpContent? content = null, string? authorization = null)
    {
        var request = new HttpRequestMessage(method, path) { Content = content };
        if (fromStudio) FromStudio(request, origin);

        if (authorization is not null) request.Headers.TryAddWithoutValidation("Authorization", authorization);
        return _studio.SendAsync(request);
    }

    public async Task<string> SendRaw(string method, string target)
    {
        var studio = _studio.BaseAddress!;
        using var socket = new System.Net.Sockets.TcpClient();
        await socket.ConnectAsync(studio.Host, studio.Port);
        await using var stream = socket.GetStream();
        string[] lines =
        [
            $"{method} {target} HTTP/1.1", "Host: localhost", "X-Studio: 1", $"Origin: {StudioHost.PublicUrl}",
            $"Cookie: {_cookies.GetCookieHeader(studio)}", "Content-Length: 0", "Connection: close", "", "",
        ];
        await stream.WriteAsync(System.Text.Encoding.ASCII.GetBytes(string.Join("\r\n", lines)));
        using var reader = new StreamReader(stream);
        return await reader.ReadToEndAsync();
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
