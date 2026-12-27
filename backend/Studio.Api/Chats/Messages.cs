using System.Text.Json;
using System.Text.Json.Nodes;
using Studio.Api.Chats.Data;

namespace Studio.Api.Chats;

public static class Messages
{
    public static string ReplyId(Guid turn) => $"answer-{turn}";

    public static bool IsQuestion(JsonElement message) =>
        message.ValueKind == JsonValueKind.Object && Text(message, "type") == "human" && Guid.TryParseExact(Text(message, "id"), "D", out _);

    public static bool StartsFresh(JsonElement message) =>
        Text(Part(Part(Part(message, "additional_kwargs"), "question"), "action"), "kind") == "fresh_start";

    public static JsonElement? ReplyTo(Guid turn, IReadOnlyList<JsonElement> messages)
    {
        var id = ReplyId(turn);
        foreach (var message in messages)
            if (Text(message, "id") == id)
                return message;
        return null;
    }

    public static Turn Read(JsonElement message, Guid chat, int position, DateTimeOffset askedAt, Answer answer)
    {
        var extra = Part(message, "additional_kwargs");
        var question = Part(extra, "question");
        var words = Text(question, "words") ?? Text(message, "content") ?? "";
        var items = ItemsIn(question);
        return new Turn
        {
            Id = Guid.Parse(Text(message, "id")!),
            ChatId = chat,
            Position = position,
            Words = words,
            Network = Text(question, "network"),
            Screen = ScreenIn(question, extra),
            AskedAt = askedAt,
            Items = items,
            Tags = TagsIn(extra, words, items),
            Press = PressIn(question),
            Answer = answer,
        };
    }

    public static JsonArray Write(IEnumerable<Turn> turns)
    {
        var messages = new JsonArray();
        foreach (var turn in turns)
        {
            messages.Add(Write(turn));
            if (turn.Answer.Reply is { } reply) messages.Add(JsonNode.Parse(reply));
        }

        return messages;
    }

    static JsonObject Write(Turn turn)
    {
        var question = new JsonObject
        {
            ["words"] = turn.Words,
            ["about"] = new JsonArray([.. turn.Items.OrderBy(item => item.Position).Select(Write)]),
        };
        Put(question, "network", turn.Network);
        if (turn.Press is { } press) question["action"] = Write(press);

        var extra = new JsonObject { ["question"] = question };
        if (turn.Screen is { } screen && JsonNode.Parse(screen) is JsonObject shown)
        {
            if (shown["view"] is { } view) question["view"] = view.DeepClone();
            if (shown["map_view"] is { } map) extra["map_view"] = map.DeepClone();
        }

        if (turn.Tags.Count > 0) extra["tags"] = new JsonArray([.. turn.Tags.OrderBy(tag => tag.Position).Select(tag => Write(tag, turn.Items))]);

        return new JsonObject
        {
            ["type"] = "human",
            ["id"] = turn.Id.ToString(),
            ["content"] = turn.Words,
            ["additional_kwargs"] = extra,
        };
    }

    static JsonObject Write(TurnItem item)
    {
        var written = new JsonObject { ["kind"] = item.Kind };
        Put(written, "id", item.StoreId);
        var on = new JsonObject();
        Put(on, "sectionId", item.SectionId);
        Put(on, "pipelineId", item.PipelineId);
        Put(on, "attribute", item.Attribute);
        if (on.Count > 0) written["on"] = on;
        return written;
    }

    static JsonObject Write(TurnTag tag, List<TurnItem> items) => new()
    {
        ["start"] = tag.StartsAt,
        ["end"] = tag.EndsAt,
        ["kind"] = tag.Kind,
        ["ids"] = new JsonArray([.. tag.Names.OrderBy(name => name.ItemPosition)
            .Select(name => JsonValue.Create(items.Single(item => item.Position == name.ItemPosition).StoreId))]),
    };

    static JsonObject Write(Press press)
    {
        var written = new JsonObject { ["kind"] = press.Action };
        Put(written, "finding", press.Finding);
        Put(written, "target", press.Target);
        Put(written, "offer", press.CardId);
        Put(written, "state", press.Outcome);
        Put(written, "detail", press.Detail);
        Put(written, "section_id", press.SectionId);
        Put(written, "attribute", press.Attribute);
        return written;
    }

    static List<TurnItem> ItemsIn(JsonElement question)
    {
        if (Part(question, "about") is not { ValueKind: JsonValueKind.Array } about) return [];

        return [.. about.EnumerateArray().Select((item, position) =>
        {
            var on = Part(item, "on");
            return new TurnItem
            {
                Position = position,
                Kind = Text(item, "kind") ?? "",
                StoreId = Text(item, "id"),
                SectionId = Text(on, "sectionId"),
                PipelineId = Text(on, "pipelineId"),
                Attribute = Text(on, "attribute"),
            };
        })];
    }

    static List<TurnTag> TagsIn(JsonElement extra, string words, List<TurnItem> items)
    {
        if (Part(extra, "tags") is not { ValueKind: JsonValueKind.Array } tags) return [];

        return [.. tags.EnumerateArray()
            .Where(tag => TurnTag.Kinds.Contains(Text(tag, "kind")) && Number(tag, "start") is >= 0 && Number(tag, "end") > Number(tag, "start") && Number(tag, "end") <= words.Length)
            .Select((tag, position) => new TurnTag
            {
                Position = position,
                Kind = Text(tag, "kind")!,
                StartsAt = Number(tag, "start")!.Value,
                EndsAt = Number(tag, "end")!.Value,
                Names = NamesIn(tag, items),
            })];
    }

    static List<TagItem> NamesIn(JsonElement tag, List<TurnItem> items)
    {
        if (Part(tag, "ids") is not { ValueKind: JsonValueKind.Array } named) return [];

        var ids = named.EnumerateArray().Where(id => id.ValueKind == JsonValueKind.String).Select(id => id.GetString()).ToHashSet();
        return [.. items.Where(item => item.StoreId is not null && ids.Contains(item.StoreId))
            .DistinctBy(item => item.StoreId).Select(item => new TagItem { ItemPosition = item.Position })];
    }

    static Press? PressIn(JsonElement question)
    {
        var action = Part(question, "action");
        if (action.ValueKind != JsonValueKind.Object) return null;

        return new Press
        {
            Action = Text(action, "kind") ?? "",
            Finding = Text(action, "finding"),
            Target = Text(action, "target"),
            CardId = Text(action, "offer"),
            Outcome = Text(action, "state"),
            Detail = Text(action, "detail"),
            SectionId = Text(action, "section_id"),
            Attribute = Text(action, "attribute"),
        };
    }

    static string? ScreenIn(JsonElement question, JsonElement extra)
    {
        var screen = new JsonObject();
        if (Part(question, "view") is { ValueKind: JsonValueKind.Object } view) screen["view"] = JsonNode.Parse(view.GetRawText());
        if (Part(extra, "map_view") is { ValueKind: JsonValueKind.Object } map) screen["map_view"] = JsonNode.Parse(map.GetRawText());
        return screen.Count > 0 ? screen.ToJsonString() : null;
    }

    static JsonElement Part(JsonElement from, string name) =>
        from.ValueKind == JsonValueKind.Object && from.TryGetProperty(name, out var part) ? part : default;

    static int? Number(JsonElement from, string name) =>
        Part(from, name) is { ValueKind: JsonValueKind.Number } number && number.TryGetInt32(out var value) ? value : null;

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

    static void Put(JsonObject into, string name, string? value)
    {
        if (value is not null) into[name] = value;
    }
}
