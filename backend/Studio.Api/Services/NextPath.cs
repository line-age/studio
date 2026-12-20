using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.Extensions;
using Microsoft.AspNetCore.WebUtilities;

namespace Studio.Api.Services;

public sealed partial class NextPath
{
    public string Safe(string? next)
    {
        if (next is null || !next.StartsWith('/') || next.StartsWith("//") || next.StartsWith("/\\"))
            return "/";

        if (next.IndexOfAny(['\r', '\n', '\t', '\\']) >= 0 || BadEscape().IsMatch(next))
            return "/";

        return next;
    }

    public string With(string next, params (string Name, string Value)[] pairs)
    {
        var fragmentAt = next.IndexOf('#');
        var fragment = fragmentAt >= 0 ? next[fragmentAt..] : "";
        var withoutFragment = fragmentAt >= 0 ? next[..fragmentAt] : next;

        var queryAt = withoutFragment.IndexOf('?');
        var path = queryAt >= 0 ? withoutFragment[..queryAt] : withoutFragment;
        var query = QueryHelpers.ParseQuery(queryAt >= 0 ? withoutFragment[queryAt..] : "");

        foreach (var (name, value) in pairs)
            query[name] = value;

        var builder = new QueryBuilder(query.SelectMany(p => p.Value.Select(v => KeyValuePair.Create(p.Key, v ?? ""))));
        return path + builder.ToQueryString() + fragment;
    }

    [GeneratedRegex("%(?![0-9A-Fa-f]{2})")]
    private static partial Regex BadEscape();
}
