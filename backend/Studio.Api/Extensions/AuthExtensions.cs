using System.Globalization;
using System.Security.Claims;
using AspNet.Security.OAuth.GitHub;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.Extensions.Options;
using Studio.Api.Auth;
using Studio.Api.Config;

namespace Studio.Api.Extensions;

public static class AuthExtensions
{
    public static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(7);
    public static readonly TimeSpan SignInLifetime = TimeSpan.FromMinutes(10);

    const string Cookies = CookieAuthenticationDefaults.AuthenticationScheme;
    const string GitHub = GitHubAuthenticationDefaults.AuthenticationScheme;

    public static void RegisterAuth(this IServiceCollection services)
    {
        services.AddDataProtection().SetApplicationName("lineage-studio");
        services.AddOptions<KeyManagementOptions>()
            .Configure<IOptions<DataProtectionConfig>, ILoggerFactory>((options, config, logs) =>
                options.XmlRepository = new FileSystemXmlRepository(new DirectoryInfo(config.Value.Path), logs));

        services.AddAuthentication(Cookies)
            .AddCookie(options =>
            {
                options.Cookie.Name = "studio_session";
                options.Cookie.HttpOnly = true;
                options.Cookie.SameSite = SameSiteMode.Lax;
                options.Cookie.Path = "/";
                options.ExpireTimeSpan = SessionLifetime;
                options.SlidingExpiration = false;
                options.EventsType = typeof(SessionEvents);
            })
            .AddGitHub(options =>
            {
                options.CallbackPath = "/auth/callback";
                options.Scope.Add("read:org");
                options.UsePkce = true;
                options.SaveTokens = true;
                options.RemoteAuthenticationTimeout = SignInLifetime;
                options.BackchannelTimeout = TimeSpan.FromSeconds(10);
                options.CorrelationCookie.Name = "studio_sign_in";
                options.CorrelationCookie.HttpOnly = true;
                options.CorrelationCookie.SameSite = SameSiteMode.Lax;
                options.EventsType = typeof(SignInEvents);
            });

        services.AddOptions<CookieAuthenticationOptions>(Cookies)
            .Configure<IOptions<StudioConfig>>((options, studio) =>
                options.Cookie.SecurePolicy = SecurePolicy(studio.Value));

        services.AddOptions<GitHubAuthenticationOptions>(GitHub)
            .Configure<IOptions<GitHubConfig>, IOptions<StudioConfig>>((options, github, studio) =>
            {
                options.ClientId = github.Value.ClientId;
                options.ClientSecret = github.Value.ClientSecret;
                options.AuthorizationEndpoint = Endpoint(github.Value.Url, "login/oauth/authorize");
                options.TokenEndpoint = Endpoint(github.Value.Url, "login/oauth/access_token");
                options.UserInformationEndpoint = Endpoint(github.Value.ApiUrl, "user");
                options.CorrelationCookie.SecurePolicy = SecurePolicy(studio.Value);
            });

        services.AddScoped<SessionEvents>();
        services.AddScoped<SignInEvents>();
        services.AddAuthorization();

        services.AddHttpContextAccessor();
        services.AddScoped(provider =>
        {
            var user = provider.GetRequiredService<IHttpContextAccessor>().HttpContext?.User;
            if (user?.Identity is not { IsAuthenticated: true, Name: { } login })
                throw new InvalidOperationException("AuthenticatedUser is only for actions that require a signed-in person");

            return new AuthenticatedUser
            {
                GithubId = long.Parse(user.FindFirst(ClaimTypes.NameIdentifier)!.Value, CultureInfo.InvariantCulture),
                Login = login,
                Name = user.FindFirst(StudioClaims.Name)?.Value ?? login,
            };
        });
    }

    public static string Endpoint(string root, string path) => new Uri(new Uri(root.TrimEnd('/') + "/"), path).ToString();

    static CookieSecurePolicy SecurePolicy(StudioConfig studio) =>
        studio.SecureCookies() ? CookieSecurePolicy.Always : CookieSecurePolicy.None;
}
