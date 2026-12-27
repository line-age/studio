using System.ComponentModel.DataAnnotations;

namespace Studio.Api.Config;

public sealed class UpstreamsConfig : IOptionsConfig
{
    public static string Section => "Upstreams";

    [Required, Url] public string Store { get; set; } = "";

    [Required, Url] public string Frontend { get; set; } = "";

    [Url] public string? Agent { get; set; }

    public bool HasAgent() => !string.IsNullOrEmpty(Agent);
}
