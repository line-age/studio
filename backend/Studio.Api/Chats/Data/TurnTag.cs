namespace Studio.Api.Chats.Data;

public sealed class TurnTag
{
    public static readonly string[] Kinds = ["section", "sections", "pipeline"];

    public Guid TurnId { get; init; }
    public required int Position { get; init; }
    public required string Kind { get; init; }
    public required int StartsAt { get; init; }
    public required int EndsAt { get; init; }

    public List<TagItem> Names { get; init; } = [];
}
