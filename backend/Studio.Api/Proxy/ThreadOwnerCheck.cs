using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.Features;
using Studio.Api.Chats;
using Studio.Api.Common;

namespace Studio.Api.Proxy;

public static partial class ThreadOwnerCheck
{
    const string Id = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

    [GeneratedRegex($@"^/agent/threads/(?<thread>{Id})/(?<rest>state|history|stream/events|runs/{Id}/cancel)(\?.*)?$",
        RegexOptions.CultureInvariant)]
    private static partial Regex ThreadPath();

    public static async Task Run(HttpContext context, RequestDelegate next)
    {
        if (context.GetReverseProxyFeature().Route.Config.RouteId != "agent" || await IsTheirs(context))
        {
            await next(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status404NotFound;
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new ErrorBody("no such chat"));
    }

    static async Task<bool> IsTheirs(HttpContext context)
    {
        var target = context.Features.GetRequiredFeature<IHttpRequestFeature>().RawTarget;
        var path = ThreadPath().Match(target);
        if (!path.Success || !Allowed(context.Request.Method, path.Groups["rest"].Value)) return false;

        return await context.RequestServices.GetRequiredService<ChatLibrary>()
            .Find(Guid.Parse(path.Groups["thread"].Value), context.RequestAborted) is not null;
    }

    static bool Allowed(string method, string rest) =>
        HttpMethods.IsPost(method) || (rest == "state" && HttpMethods.IsGet(method));
}
