using Microsoft.AspNetCore.HttpLogging;

namespace Studio.Api.Auth;

public sealed class RequestLog : IHttpLoggingInterceptor
{
    public ValueTask OnRequestAsync(HttpLoggingInterceptorContext logContext)
    {
        var path = logContext.HttpContext.Request.Path;
        var watched = path.StartsWithSegments("/auth") || path.StartsWithSegments("/store") ||
                      path.StartsWithSegments("/agent");
        if (!watched) logContext.LoggingFields = HttpLoggingFields.None;
        return ValueTask.CompletedTask;
    }

    public ValueTask OnResponseAsync(HttpLoggingInterceptorContext logContext)
    {
        if (logContext.HttpContext.User.Identity?.Name is { } login)
            logContext.AddParameter("login", login);
        return ValueTask.CompletedTask;
    }
}
