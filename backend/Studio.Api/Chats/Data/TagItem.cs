namespace Studio.Api.Chats.Data;

public sealed class TagItem
{
    public Guid TurnId { get; init; }
    public int TagPosition { get; init; }
    public required int ItemPosition { get; init; }
}
