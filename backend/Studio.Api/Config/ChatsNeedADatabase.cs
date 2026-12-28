using Microsoft.Extensions.Options;

namespace Studio.Api.Config;

public sealed class ChatsNeedADatabase(IOptions<UpstreamsConfig> upstreams) : IValidateOptions<DatabaseConfig>
{
    public ValidateOptionsResult Validate(string? name, DatabaseConfig options) =>
        upstreams.Value.HasAgent() && string.IsNullOrWhiteSpace(options.ConnectionString)
            ? ValidateOptionsResult.Fail("Database:ConnectionString is required when Upstreams:Agent is set: the Agent's chats are kept there")
            : ValidateOptionsResult.Success;
}
