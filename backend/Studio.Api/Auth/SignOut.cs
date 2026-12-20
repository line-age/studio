using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Options;
using Studio.Api.Config;
using Studio.Api.Services;

namespace Studio.Api.Auth;

public sealed class SignOut(GitHubClient github, IOptions<GitHubConfig> config, TimeProvider time, ILogger<SignOut> log)
{
    public async Task Run(HttpContext context)
    {
        var token = await context.GetTokenAsync(StudioClaims.AccessToken);
        var login = context.User.Identity?.Name;
        await context.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        context.Response.Headers.CacheControl = "no-store";

        if (token is null) return;

        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(config.Value.RevokeTimeoutSeconds), time);
        var revoked = await github.Revoke(token, timeout.Token);
        revoked.Switch(
            _ => log.LogInformation("signed out {Login}", login),
            reason => log.LogWarning("signed out {Login}; token not revoked: {Reason}", login, reason));
    }
}
