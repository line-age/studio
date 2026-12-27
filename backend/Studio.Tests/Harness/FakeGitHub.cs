using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.WebUtilities;

namespace Studio.Tests.Harness;

public sealed class FakeGitHub
{
    public const string ClientId = "studio-test-client";
    public const string ClientSecret = "studio-test-secret";

    readonly ConcurrentDictionary<string, (string Challenge, string RedirectUri)> _codes = new();

    public required StandIn Web { get; init; }
    public required StandIn Api { get; init; }

    public string Token { get; set; } = "gho_thetokenthatmustneverleak0123456789";
    public long Id { get; set; } = 4242;
    public string Login { get; set; } = "rivera-test";
    public string? Name { get; set; } = "Ana Rivera";
    public string? AuthorizeError { get; set; }
    public string? TokenError { get; set; }
    public bool UserFails { get; set; }
    public int RevokeStatus { get; set; } = StatusCodes.Status204NoContent;
    public TimeSpan RevokeDelay { get; set; } = TimeSpan.Zero;

    public static async Task<FakeGitHub> Start()
    {
        FakeGitHub? github = null;
        var web = await StandIn.Start(app =>
        {
            app.MapGet("/login/oauth/authorize", (HttpRequest request) => github!.Authorize(request));
            app.MapPost("/login/oauth/access_token", (HttpRequest request) => github!.Exchange(request));
        });
        var api = await StandIn.Start(app =>
        {
            app.MapGet("/user", (HttpRequest request) => github!.User(request));
            app.MapDelete("/applications/{clientId}/token", (string clientId) => github!.Revoke());
        });
        github = new FakeGitHub { Web = web, Api = api };
        return github;
    }

    IResult Authorize(HttpRequest request)
    {
        var query = request.Query;
        var redirect = query["redirect_uri"].ToString();
        if (AuthorizeError is { } error)
            return Results.Redirect(QueryHelpers.AddQueryString(redirect,
                new Dictionary<string, string?> { ["error"] = error, ["state"] = query["state"] }));

        var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(8));
        _codes[code] = (query["code_challenge"].ToString(), redirect);
        return Results.Redirect(QueryHelpers.AddQueryString(redirect,
            new Dictionary<string, string?> { ["code"] = code, ["state"] = query["state"] }));
    }

    async Task<IResult> Exchange(HttpRequest request)
    {
        var form = await request.ReadFormAsync();
        if (TokenError is { } error) return Results.Json(new { error });

        if (form["client_id"] != ClientId || form["client_secret"] != ClientSecret)
            return Results.Json(new { error = "incorrect_client_credentials" });

        if (!_codes.TryRemove(form["code"].ToString(), out var issued))
            return Results.Json(new { error = "bad_verification_code" });

        var verifier = form["code_verifier"].ToString();
        var challenge = Base64UrlTextEncoder.Encode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
        if (challenge != issued.Challenge || form["redirect_uri"] != issued.RedirectUri)
            return Results.Json(new { error = "bad_verification_code" });

        return Results.Json(new { access_token = Token, token_type = "bearer", scope = "read:org" });
    }

    IResult User(HttpRequest request)
    {
        if (UserFails || request.Headers.Authorization != $"Bearer {Token}")
            return Results.StatusCode(StatusCodes.Status500InternalServerError);

        return Results.Json(new { id = Id, login = Login, name = Name });
    }

    async Task<IResult> Revoke()
    {
        await Task.Delay(RevokeDelay);
        return Results.StatusCode(RevokeStatus);
    }
}
