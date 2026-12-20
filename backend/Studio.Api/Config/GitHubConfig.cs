using System.ComponentModel.DataAnnotations;

namespace Studio.Api.Config;

public sealed class GitHubConfig : IOptionsConfig
{
    public static string Section => "GitHub";

    [Required, RegularExpression("^[A-Za-z0-9._-]+$")]
    public string ClientId { get; set; } = "";

    [Required] public string ClientSecret { get; set; } = "";

    [Required, Url] public string Url { get; set; } = "https://github.com";

    [Required, Url] public string ApiUrl { get; set; } = "https://api.github.com";

    [Range(1, 30)] public int RevokeTimeoutSeconds { get; set; } = 3;
}
