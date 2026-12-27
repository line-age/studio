namespace Studio.Api.Chats.Data;

public sealed class Chat
{
    public const int LongestTitle = 120;

    public required Guid Id { get; init; }
    public required Guid UserId { get; init; }
    public string? Title { get; set; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateTimeOffset LastOpenedAt { get; set; }
    public DateTimeOffset? LastAskedAt { get; set; }

    public User? User { get; init; }
}
