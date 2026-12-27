namespace Studio.Api.Auth;

public sealed class AuthenticatedUser
{
    public required long GithubId { get; init; }
    public required string Login { get; init; }
    public required string Name { get; init; }
}
