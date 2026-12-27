namespace Studio.Api.Config;

public sealed class DatabaseConfig : IOptionsConfig
{
    public static string Section => "Database";

    public string? ConnectionString { get; set; }
}
