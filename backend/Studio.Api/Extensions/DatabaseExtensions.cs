using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Studio.Api.Chats.Data;
using Studio.Api.Config;

namespace Studio.Api.Extensions;

public static class DatabaseExtensions
{
    public static void RegisterDatabase(this IServiceCollection services)
    {
        services.AddDbContext<ChatsDb>((provider, options) => options
            .UseNpgsql(provider.GetRequiredService<IOptions<DatabaseConfig>>().Value.ConnectionString)
            .UseSnakeCaseNamingConvention());
    }

    public static async Task PrepareDatabase(this WebApplication app)
    {
        if (!app.Services.GetRequiredService<IOptions<UpstreamsConfig>>().Value.HasAgent()) return;

        await using var scope = app.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<ChatsDb>().Database.MigrateAsync(app.Lifetime.ApplicationStopping);
    }
}
