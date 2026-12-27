using System.Text.Json;
using Studio.Api.Chats.Data;

namespace Studio.Api.Chats;

public static class Messages
{
    public static bool IsQuestion(JsonElement message) =>
        message.ValueKind == JsonValueKind.Object && Text(message, "type") == "human" && Guid.TryParseExact(Text(message, "id"), "D", out _);

    public static bool StartsFresh(JsonElement message) => Text(Action(message), "kind") == "fresh_start";

    public static string? TitleFrom(JsonElement message)
    {
        if (Action(message).ValueKind == JsonValueKind.Object) return null;

        var words = Text(Question(message), "words") ?? Text(message, "content") ?? "";
        var line = string.Join(' ', words.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (line == "") return null;
        if (line.Length <= Chat.LongestTitle) return line;

        var end = char.IsHighSurrogate(line[Chat.LongestTitle - 1]) ? Chat.LongestTitle - 1 : Chat.LongestTitle;
        return line[..end].TrimEnd();
    }

    static JsonElement Question(JsonElement message) => Part(Part(message, "additional_kwargs"), "question");

    static JsonElement Action(JsonElement message) => Part(Question(message), "action");

    static JsonElement Part(JsonElement from, string name) =>
        from.ValueKind == JsonValueKind.Object && from.TryGetProperty(name, out var part) ? part : default;

    static string? Text(JsonElement from, string name)
    {
        if (Part(from, name) is not { ValueKind: JsonValueKind.String } text) return null;
        try
        {
            return text.GetString()!.Replace("\0", "");
        }
        catch (InvalidOperationException)
        {
            return null;
        }
    }
}
