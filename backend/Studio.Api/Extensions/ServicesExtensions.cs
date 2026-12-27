using System.Net.Http.Headers;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Studio.Api.Auth;
using Studio.Api.Chats;
using Studio.Api.Config;
using Studio.Api.Controllers;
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

        services.AddHttpClient<AgentClient>((provider, client) =>
        {
            var upstreams = provider.GetRequiredService<IOptions<UpstreamsConfig>>().Value;
            client.BaseAddress = new Uri((upstreams.Agent ?? "http://agent.invalid").TrimEnd('/') + "/");
            client.Timeout = Timeout.InfiniteTimeSpan;
        });

        services.AddScoped<AgentIsSetUp>();
        services.AddScoped<ChatLibrary>();
        services.AddScoped<EarlierChat>();
        services.AddScoped<Asking>();
        services.AddScoped<ThreadRestorer>();
        services.AddScoped<AnswerSaver>();
        services.AddHostedService<AnswerFollower>();

        services.AddHttpLogging(options =>
        {
            options.LoggingFields = HttpLoggingFields.RequestMethod | HttpLoggingFields.RequestPath |
                                    HttpLoggingFields.ResponseStatusCode | HttpLoggingFields.Duration;
            options.CombineLogs = true;
        });
        services.AddHttpLoggingInterceptor<RequestLog>();
    }
}
