namespace Studio.Api.Chats.Data;

public sealed class Answer
{
    public Guid TurnId { get; init; }
    public required AnswerState State { get; set; }
    public Guid? RunId { get; set; }
    public string? Reply { get; set; }
    public DateTimeOffset? FinishedAt { get; set; }

    public Turn? Turn { get; init; }
}

public enum AnswerState
{
    Running,
    Done,
    Stopped,
    Failed,
}
