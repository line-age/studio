namespace Studio.Api.Chats.Data;

public sealed class Press
{
    public static readonly string[] Actions = ["propose", "search", "outcome", "fresh_start", "way"];
    public static readonly string[] Outcomes = ["done", "declined", "failed", "out_of_date", "dismissed", "undone"];

    public Guid TurnId { get; init; }
    public required string Action { get; init; }
    public string? Finding { get; init; }
    public string? Target { get; init; }
    public string? CardId { get; init; }
    public string? Outcome { get; init; }
    public string? Detail { get; init; }
    public string? SectionId { get; init; }
    public string? Attribute { get; init; }
}
