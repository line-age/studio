using Microsoft.Extensions.Options;
using Studio.Api.Config;

namespace Studio.Api.Extensions;

public static class OptionsExtensions
{
    public static OptionsBuilder<TConfig> AddConfig<TConfig>(this WebApplicationBuilder builder)
        where TConfig : class, IOptionsConfig
    {
        return builder.Services.AddOptions<TConfig>()
            .Bind(builder.Configuration.GetSection(TConfig.Section))
            .ValidateDataAnnotations()
            .ValidateOnStart();
    }
}
