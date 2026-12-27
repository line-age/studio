using Microsoft.Extensions.Options;
using Studio.Api.Config;

namespace Studio.Api.Extensions;

public static class ConfigurationExtensions
{
    public static void RegisterConfigs(this WebApplicationBuilder builder)
    {
        builder.AddConfig<StudioConfig>();
        builder.AddConfig<GitHubConfig>();
        builder.AddConfig<UpstreamsConfig>();
        builder.AddConfig<DataProtectionConfig>();
        builder.AddConfig<DatabaseConfig>();
        builder.Services.AddSingleton<IValidateOptions<DatabaseConfig>, ChatsNeedADatabase>();
    }
}
