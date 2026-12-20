using System.Net.Http.Headers;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Studio.Api.Auth;
using Studio.Api.Config;
using Studio.Api.Services;

namespace Studio.Api.Extensions;

public static class ServicesExtensions
{
    public static void RegisterAppServices(this IServiceCollection services)
    {
        services.TryAddSingleton(TimeProvider.System);

        services.AddSingleton<NextPath>();
        services.AddScoped<SignOut>();
        services.AddTransient<FromStudioCheck>();

        services.AddHttpClient<StoreClient>((provider, client) =>
        {
            var upstreams = provider.GetRequiredService<IOptions<UpstreamsConfig>>().Value;
            client.BaseAddress = new Uri(upstreams.Store.TrimEnd('/') + "/");
            client.Timeout = TimeSpan.FromSeconds(10);
        });

        services.AddHttpClient<GitHubClient>((provider, client) =>
        {
            var github = provider.GetRequiredService<IOptions<GitHubConfig>>().Value;
            client.BaseAddress = new Uri(github.ApiUrl.TrimEnd('/') + "/");
            client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("lineage-studio", "1"));
            client.Timeout = TimeSpan.FromSeconds(10);
        });

        services.AddHttpLogging(options =>
        {
            options.LoggingFields = HttpLoggingFields.RequestMethod | HttpLoggingFields.RequestPath |
                                    HttpLoggingFields.ResponseStatusCode | HttpLoggingFields.Duration;
            options.CombineLogs = true;
        });
        services.AddHttpLoggingInterceptor<RequestLog>();
    }
}
