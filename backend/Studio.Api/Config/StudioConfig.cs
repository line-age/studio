using System.ComponentModel.DataAnnotations;

namespace Studio.Api.Config;

public sealed class StudioConfig : IOptionsConfig, IValidatableObject
{
    public static string Section => "Studio";

    [Required, Url] public string PublicUrl { get; set; } = "";

    public Uri PublicUri() => new(PublicUrl);

    public string Origin() => PublicUri().GetLeftPart(UriPartial.Authority);

    public bool SecureCookies() => PublicUri().Scheme == Uri.UriSchemeHttps;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        var uri = PublicUri();

        if (uri.AbsolutePath != "/" || uri.Query != "" || uri.Fragment != "" || uri.UserInfo != "")
            yield return new("must be an origin only, such as https://studio.example.org", [nameof(PublicUrl)]);

        var local = uri.Host is "localhost" or "127.0.0.1";
        if (uri.Scheme != Uri.UriSchemeHttps && !(uri.Scheme == Uri.UriSchemeHttp && local))
            yield return new("must be https; plain http only on localhost or 127.0.0.1", [nameof(PublicUrl)]);
    }
}
