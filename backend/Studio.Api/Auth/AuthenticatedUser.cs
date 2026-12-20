namespace Studio.Api.Auth;

public sealed class AuthenticatedUser
{
    public required string Login { get; init; }
    public required string Name { get; init; }
}
