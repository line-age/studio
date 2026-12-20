using AspNet.Security.OAuth.GitHub;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Studio.Api.Auth;
using Studio.Api.Services;

namespace Studio.Api.Controllers;

public sealed record MeResponse(string Name, string Login);

[ApiController]
[Route("auth")]
public sealed class AuthController : ControllerBase
{
    [HttpGet("login")]
    [AllowAnonymous]
    public ChallengeHttpResult Login([FromQuery] string? next, [FromQuery] string? account,
        [FromServices] NextPath nextPath)
    {
        var properties = new AuthenticationProperties { RedirectUri = nextPath.Safe(next) };
        if (account == "choose") properties.Items[SignInEvents.AccountItem] = "choose";

        return TypedResults.Challenge(properties, [GitHubAuthenticationDefaults.AuthenticationScheme]);
    }

    [HttpGet("me")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Ok<MeResponse> Me([FromServices] AuthenticatedUser user) =>
        TypedResults.Ok(new MeResponse(user.Name, user.Login));

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<NoContent> Logout([FromServices] SignOut signOut)
    {
        await signOut.Run(HttpContext);
        return TypedResults.NoContent();
    }
}
