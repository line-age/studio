using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Extensions.Options;
using Studio.Api.Auth;
using Studio.Api.Common;
using Studio.Api.Proxy;
using Yarp.ReverseProxy.Configuration;
using Yarp.ReverseProxy.Transforms;

namespace Studio.Api.Extensions;

public static class ProxyExtensions
{
    public static void RegisterProxy(this IServiceCollection services)
    {
        services.AddSingleton<IProxyConfigProvider, StudioProxyConfig>();
        services.AddReverseProxy().AddTransforms(context =>
        {
            var metadata = context.Route.Metadata ?? new Dictionary<string, string>();
            var prefix = metadata.GetValueOrDefault(StudioProxyConfig.PrefixKey) ?? "";
            if (prefix != "") context.AddPathRemovePrefix(prefix);
            context.AddRequestTransform(transform =>
            {
                if (RawPathAndQuery(transform.HttpContext) is { } raw && raw.StartsWith(prefix + "/", StringComparison.OrdinalIgnoreCase))
                    transform.ProxyRequest.RequestUri =
                        new Uri(transform.DestinationPrefix.TrimEnd('/') + raw[prefix.Length..]);
                return ValueTask.CompletedTask;
            });

            context.AddRequestHeaderRemove("Cookie");
            context.AddRequestHeaderRemove("Authorization");

            if (metadata.GetValueOrDefault(StudioProxyConfig.TokenKey) == "yes")
                context.AddRequestTransform(async transform =>
                {
                    var token = await transform.HttpContext.GetTokenAsync(StudioClaims.AccessToken);
                    transform.ProxyRequest.Headers.Authorization = new("Bearer", token);
                });
        });
    }

    static string? RawPathAndQuery(HttpContext context)
    {
        var raw = context.Features.Get<IHttpRequestFeature>()!.RawTarget;
        return raw.StartsWith('/') && Uri.TryCreate("http://studio" + raw, UriKind.Absolute, out var target)
            ? target.PathAndQuery
            : null;
    }

    public static Task ValidateSettings(this WebApplication app) =>
        app.Services.GetRequiredService<IAsyncStartupValidator>().ValidateAsync(app.Lifetime.ApplicationStopping);

    public static void MapStudioProxy(this WebApplication app)
    {
        app.MapReverseProxy(proxy =>
        {
            proxy.Use(NameTheServiceThatFailed);
            proxy.Use(ThreadOwnerCheck.Run);
        });

        app.MapNotSetUp("/agent", "the Agent is not set up here");
        app.MapNotSetUp("/scans", "map scans are not set up here");
    }

    static void MapNotSetUp(this WebApplication app, string prefix, string says) =>
        app.Map(prefix + "/{**rest}", () => TypedResults.NotFound(new ErrorBody(says)))
            .WithOrder(500)
            .AllowAnonymous();

    static async Task NameTheServiceThatFailed(HttpContext context, RequestDelegate next)
    {
        await next(context);
        if (context.GetForwarderErrorFeature() is null || context.Response.HasStarted) return;

        var name = context.GetReverseProxyFeature().Route.Config.Metadata?.GetValueOrDefault(StudioProxyConfig.NameKey);
        context.Response.StatusCode = StatusCodes.Status502BadGateway;
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new ErrorBody($"{name} did not answer"));
    }
}
