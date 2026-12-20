using System.ComponentModel.DataAnnotations;

namespace Studio.Api.Config;

public sealed class DataProtectionConfig : IOptionsConfig
{
    public static string Section => "DataProtection";

    [Required] public string Path { get; set; } = "";
}
