import re
from collections.abc import Iterator
from typing import NamedTuple

from src.answer.render import Read, Unfillable, feature_name, short_id, value_words
from src.clients import value_rules
from src.json_types import Json

_CODE = re.compile(r"\b[0-9a-f]{8}\b")
_QUOTED = re.compile(r"[\"“][^\"”]*[\"”]")
_SENTENCE_END = re.compile(r"[.!?:]\s+(?=[A-Z\d\x00])|;|\n")
_LISTED = re.compile(r"[\s,]*(?:(?:and|or)\b)?\s*(?:the\b)?\s*(?:sections?\b)?\s*", re.IGNORECASE)
_DENIED = re.compile(
    r"\b(?:not|no|none|never|nothing|nobody|neither|nor|cannot|unlike|without)\b|n't\b",
    re.IGNORECASE,
)
_SOMETHING_ELSE = re.compile(
    r"\b(?:another|others?|neighbou?r\w*|touching|nearest|nearby|closest|pipelines?|lines?|"
    r"that section|which)\b",
    re.IGNORECASE,
)
_IT = re.compile(r"\b(?:it|its|this section|the section|this pipeline)\b", re.IGNORECASE)
_SAYS_WHOSE = {
    "owner": re.compile(r"\bown(?:s|ed|ers?|ership)?\b", re.IGNORECASE),
    "operator": re.compile(r"\boperat(?:es?|ed|ors?|ing)\b", re.IGNORECASE),
}


class _Mention(NamedTuple):
    kind: str
    said: str
    start: int
    end: int


class _Pair(NamedTuple):
    feature_id: str
    value: str
    sentence: str


def sentences(text: str) -> list[str]:
    return [s for s in _SENTENCE_END.split(text) if s.strip()]


def denies(sentence: str) -> bool:
    return _DENIED.search(sentence) is not None


def _value(claim: Json) -> str | None:
    try:
        return value_words(claim).rstrip(".")
    except Unfillable:
        return None


def _bound_facts() -> frozenset[str]:
    return frozenset(
        key
        for key, rule in value_rules.RULES.items()
        if rule["value_type"] in ("text", "quantity") and key != "name"
    )


def _values(read: Read) -> dict[str, list[Json]]:
    out: dict[str, list[Json]] = {}
    facts = _bound_facts()
    for claim in read.claims.values():
        value = _value(claim) if claim["attribute_key"] in facts else None
        if value:
            out.setdefault(value, []).append(claim)
    return out


def _features(read: Read) -> dict[str, str]:
    named: dict[str, list[str]] = {}
    for fid, feature in read.features.items():
        for name in {feature_name(feature), short_id(fid)}:
            named.setdefault(name, []).append(fid)
    return {name: ids[0] for name, ids in named.items() if len(ids) == 1}


def _holders(feature_id: str, read: Read) -> set[str]:
    own = {feature_id, *read.scope.get(feature_id, [])}
    joined: set[str] = set()
    for link in read.links.values():
        ends = {link["from_feature_id"], link["to_feature_id"]}
        if link["relation"] == "part_of" and link["status"] != "rejected" and ends & own:
            joined |= ends
    return own | joined


def _marked(text: str, names: list[str]) -> tuple[str, list[str]]:
    if not names:
        return text, []
    said: list[str] = []
    longest = "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True))

    def mark(match: re.Match[str]) -> str:
        said.append(match.group(1))
        ends = match.group(2) and re.match(r"\s+[A-Z]|\s*$", text[match.end() :])
        return f"\x00{len(said) - 1}\x00" + (match.group(2) if ends else "")

    return re.sub(rf"(?<![\w])({longest})(?!\w)(\.?)", mark, text), said


def _mentions(sentence: str, said: list[str], values: dict[str, list[Json]]) -> list[_Mention]:
    out: list[_Mention] = []
    for match in re.finditer(r"\x00(\d+)\x00|\b[0-9a-f]{8}\b", sentence):
        word = said[int(match.group(1))] if match.group(1) else match.group()
        kind = "value" if word in values else "feature"
        out.append(_Mention(kind, word, match.start(), match.end()))
    return out


def _runs(sentence: str, mentions: list[_Mention]) -> list[list[_Mention]]:
    runs: list[list[_Mention]] = []
    for mention in mentions:
        last = runs[-1][-1] if runs else None
        between = sentence[last.end : mention.start] if last else ""
        if last and last.kind == mention.kind and _LISTED.fullmatch(between):
            runs[-1].append(mention)
        else:
            runs.append([mention])
    return runs


def _matched(runs: list[list[_Mention]]) -> list[tuple[list[_Mention], list[_Mention]]]:
    kinds = [run[0].kind for run in runs]
    if kinds.count("feature") == 1:
        features = runs[kinds.index("feature")]
        return [(features, run) for run in runs if run is not features]
    if kinds[0] == "feature" and kinds[-1] == "value":
        out: list[tuple[list[_Mention], list[_Mention]]] = []
        features = runs[0]
        for run in runs:
            if run[0].kind == "feature":
                features = run
            else:
                out.append((features, run))
        return out
    if len(kinds) % 2 == 0 and kinds == ["value", "feature"] * (len(kinds) // 2):
        return [(runs[i + 1], runs[i]) for i in range(0, len(runs), 2)]
    return []


def _pairs(text: str, read: Read, values: dict[str, list[Json]]) -> Iterator[_Pair]:
    features = _features(read)
    marked, said = _marked(_QUOTED.sub(" ", text), [*features, *values])
    asked = read.asked_about or []
    for sentence in sentences(marked):
        mentions = _mentions(sentence, said, values)
        stated = [m for m in mentions if m.kind == "value"]
        if not stated or denies(sentence):
            continue
        if len(stated) == len(mentions):
            alone = len(asked) == 1 and _IT.search(sentence)
            if alone and not _SOMETHING_ELSE.search(sentence):
                yield from (_Pair(asked[0], m.said, sentence) for m in stated)
            continue
        for named, run in _matched(_runs(sentence, mentions)):
            if len(named) > 1 and len(run) > 1:
                continue
            for feature in named:
                if feature.said in features:
                    yield from (_Pair(features[feature.said], m.said, sentence) for m in run)


def _said_together(pair: _Pair, read: Read) -> bool:
    name = feature_name(read.features[pair.feature_id])
    names = (name, short_id(pair.feature_id))
    return any(
        pair.value in line and any(n in line for n in names)
        for item in (*read.worked.values(), *read.leads.values())
        for line in re.split(r";|\n|\.\s", item["text"])
    )


def _fact_said(sentence: str) -> str | None:
    said = [fact for fact, words in _SAYS_WHOSE.items() if words.search(sentence)]
    return said[0] if len(said) == 1 else None


def misplaced(text: str, read: Read) -> list[str]:
    values = _values(read)
    found: list[str] = []
    for pair in _pairs(text, read, values):
        if pair.feature_id not in read.features:
            continue
        holders = _holders(pair.feature_id, read)
        held = {c["attribute_key"] for c in values[pair.value] if c["feature_id"] in holders}
        name = feature_name(read.features[pair.feature_id])
        fact = _fact_said(pair.sentence)
        if not held:
            if not _said_together(pair, read):
                found.append(f"{pair.value} was read of something else, not of {name}")
        elif fact and fact not in held and held <= set(_SAYS_WHOSE):
            found.append(
                f"{pair.value} was read as the {' and '.join(sorted(held))}, not the {fact}"
            )
    return list(dict.fromkeys(found))


def without_codes(text: str) -> str:
    return _CODE.sub(" ", text)


def sizes_not_read(text: str, held: str) -> list[str]:
    units: set[str] = set()
    for rule in value_rules.RULES.values():
        named: list[str] = rule.get("units") or []
        units.update(named)
    listed = "|".join(sorted(re.escape(unit) for unit in units))
    sized = "|".join(value_rules.fact_label(k).lower() for k in value_rules.quantities(None))
    size = re.compile(
        rf"(?<![\w.])(\d+(?:\.\d+)?)[ -]({listed})\b"
        rf"(?=\.?(?:\s*$|\s*[,;)\n]|\s+(?:pipe|{sized}|and|or|wide|line|section)\b)|\.\s)"
    )
    read = {(n, u) for n, u in re.findall(rf"(\d+(?:\.\d+)?)[ -]({listed})\b", held)}
    said = dict.fromkeys(size.findall(text))
    return [f"{n} {u}" for n, u in said if (n, u) not in read]
