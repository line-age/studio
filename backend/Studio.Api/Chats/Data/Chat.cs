namespace Studio.Api.Chats.Data;

public sealed class Chat
{
    public const int LongestTitle = 120;

    public required Guid Id { get; init; }
    public required Guid PersonId { get; init; }
    public string? Title { get; set; }
    public required DateTimeOffset CreatedAt { get; init; }
    public required DateTimeOffset OpenedAt { get; set; }

    public Person? Person { get; init; }
    public List<Turn> Turns { get; init; } = [];
    public AgentState? AgentState { get; set; }
}
