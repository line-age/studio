using Microsoft.Extensions.Options;
using Studio.Api.Common;
using Studio.Api.Config;

namespace Studio.Api.Auth;

public sealed class FromStudioCheck(IOptions<StudioConfig> studio, ILogger<FromStudioCheck> log) : IMiddleware
{
    public static bool Guards(HttpContext context)
    {
        var path = context.Request.Path;
        return path.StartsWithSegments("/store")
            || path.StartsWithSegments("/agent")
            || path.StartsWithSegments("/chats")
            || path.StartsWithSegments("/auth/logout");
    }

    public async Task InvokeAsync(HttpContext context, RequestDelegate next)
    {
        var request = context.Request;
        var reads = HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method);
        var fromStudio = request.Headers["X-Studio"] == "1" && request.Headers.Origin == studio.Value.Origin();

        if (reads || fromStudio)
        {
            await next(context);
            return;
        }

        log.LogWarning("refused: not from Studio {Method} {Path}", request.Method, request.Path);
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        context.Response.Headers.CacheControl = "no-store";
        await context.Response.WriteAsJsonAsync(new ErrorBody("this request did not come from Studio"));
    }
}
