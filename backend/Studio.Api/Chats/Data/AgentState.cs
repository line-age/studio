namespace Studio.Api.Chats.Data;

public sealed class AgentState
{
    public Guid ChatId { get; init; }
    public required string Cite { get; set; }
}
