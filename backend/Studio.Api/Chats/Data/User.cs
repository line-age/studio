namespace Studio.Api.Chats.Data;

public sealed class User
{
    public required Guid Id { get; init; }
    public required long GithubId { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
}
