namespace Studio.Api.Chats.Data;

public sealed class Turn
{
    public required Guid Id { get; init; }
    public Guid ChatId { get; init; }
    public required int Position { get; init; }
    public required string Words { get; init; }
    public string? Network { get; init; }
    public string? Screen { get; init; }
    public required DateTimeOffset AskedAt { get; init; }

    public Chat? Chat { get; init; }
    public List<TurnItem> Items { get; init; } = [];
    public List<TurnTag> Tags { get; init; } = [];
    public Press? Press { get; init; }
    public required Answer Answer { get; init; }
}
