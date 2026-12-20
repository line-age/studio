using Microsoft.Extensions.Options;
using Studio.Api.Config;

namespace Studio.Api.Extensions;

public static class PublicAddressExtensions
{
    public static void UsePublicAddress(this WebApplication app)
    {
        var studio = app.Services.GetRequiredService<IOptions<StudioConfig>>();
        app.Use((context, next) =>
        {
            var uri = studio.Value.PublicUri();
            context.Request.Scheme = uri.Scheme;
            context.Request.Host = uri.IsDefaultPort ? new HostString(uri.Host) : new HostString(uri.Host, uri.Port);
            return next(context);
        });
    }
}
