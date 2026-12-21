using System.Security.Claims;
using AspNet.Security.OAuth.GitHub;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.OAuth;
using Microsoft.AspNetCore.WebUtilities;
using Studio.Api.Services;

namespace Studio.Api.Auth;

public sealed class SignInEvents(StoreClient store, NextPath next, ILogger<SignInEvents> log) : OAuthEvents
{
    public const string AccountItem = "account";

    public override Task RedirectToAuthorizationEndpoint(RedirectContext<OAuthOptions> context)
    {
        var target = context.RedirectUri;
        if (context.Properties.Items.TryGetValue(AccountItem, out var account) && account == "choose")
            target = QueryHelpers.AddQueryString(target, "prompt", "select_account");

        Redirect(context.Response, target);
        return Task.CompletedTask;
    }

    public override Task AccessDenied(AccessDeniedContext context)
    {
        Redirect(context.Response, next.Safe(context.ReturnUrl));
        context.HandleResponse();
        return Task.CompletedTask;
    }

    public override Task RemoteFailure(RemoteFailureContext context)
    {
        log.LogWarning("sign-in failed: {Reason}", context.Failure?.Message);
        var back = next.Safe(context.Properties?.RedirectUri);
        Redirect(context.Response, next.With(back, ("sign_in", "failed")));
        context.HandleResponse();
        return Task.CompletedTask;
    }

    public override async Task TicketReceived(TicketReceivedContext context)
    {
        var properties = context.Properties!;
        var identity = (ClaimsIdentity)context.Principal!.Identity!;
        var login = identity.Name ?? "";
        var back = next.Safe(context.ReturnUri);
        var token = properties.GetTokenValue(StudioClaims.AccessToken) ?? "";

        var answer = await store.WhoIs(token, context.HttpContext.RequestAborted);
        answer.Switch(
            person =>
            {
                identity.AddClaim(new Claim(StudioClaims.Name, DisplayName(person, identity, login)));
                properties.IsPersistent = true;
                context.Response.Headers.CacheControl = "no-store";
                log.LogInformation("signed in {Login}", login);
            },
            refusal =>
            {
                var outcome = refusal.Kind switch
                {
                    StoreRefusalKind.NotInTeam => next.With(back, ("sign_in", "not_in_team"), ("login", login)),
                    StoreRefusalKind.Failed => next.With(back, ("sign_in", "failed")),
                };
                log.LogWarning("sign-in refused for {Login}: {Reason}", login, refusal.Reason);
                Redirect(context.Response, outcome);
                context.HandleResponse();
            });
    }

    static string DisplayName(StorePerson person, ClaimsIdentity identity, string login)
    {
        var github = identity.FindFirst(GitHubAuthenticationConstants.Claims.Name)?.Value;
        return new[] { github, person.Name, login }.First(name => !string.IsNullOrWhiteSpace(name))!;
    }

    static void Redirect(HttpResponse response, string target)
    {
        response.Headers.CacheControl = "no-store";
        response.Redirect(target);
    }
}
