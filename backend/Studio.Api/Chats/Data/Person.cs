namespace Studio.Api.Chats.Data;

public sealed class Person
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public required long GithubId { get; init; }
    public required DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? EarlierChatSettledAt { get; set; }
}
