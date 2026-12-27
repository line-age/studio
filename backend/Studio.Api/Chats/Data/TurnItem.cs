namespace Studio.Api.Chats.Data;

public sealed class TurnItem
{
    public static readonly string[] Kinds = ["pipeline", "section", "claim", "citation", "link"];

    public Guid TurnId { get; init; }
    public required int Position { get; init; }
    public required string Kind { get; init; }
    public string? StoreId { get; init; }
    public string? SectionId { get; init; }
    public string? PipelineId { get; init; }
    public string? Attribute { get; init; }
}
