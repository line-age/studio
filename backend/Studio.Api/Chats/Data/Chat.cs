namespace Studio.Api.Chats.Data;

public sealed class Chat
{
    public const int LongestTitle = 120;

    public long Id { get; init; }
    public required long UserId { get; init; }
    public required Guid ThreadId { get; init; }
    public string? Title { get; set; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateTimeOffset LastOpenedAt { get; set; }
    public DateTimeOffset? LastAskedAt { get; set; }

    public User? User { get; init; }
}
