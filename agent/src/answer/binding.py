import re
from collections.abc import Iterator
from typing import NamedTuple

from src.answer.marking import QUOTED, marked, things_named
from src.answer.render import Read, Unfillable, feature_name, short_id, value_words
from src.clients import value_rules
from src.json_types import Json

_THING = r"thing\d+\b"
_VALUE = r"value\d+\b"
_THINGS = rf"(?:both )?{_THING}(?:(?:, (?:and )?| and ){_THING})*"
_SUBJECT = rf"(?P<subject>{_THINGS}|it|this|this section|the section|this pipeline)\b"
_VALUES = (
    rf"(?P<values>{_VALUE}(?:(?:, (?:and )?| and ){_VALUE})*)(?!['’]s)"
    r"(?! (?:owns|owned|operates|operated|runs|ran|is|was|has|had|wider|narrower|larger|"
    r"smaller|more|less|longer|shorter)\b)"
)
_VALUE_FIRST = rf"(?P<values>{_VALUE})"
_IS = r"(?: is| was| are| were)"
_IS_OR_HAS = rf"(?:(?:{_IS}| has| had| have| with| at|:)(?: also| about| only)*(?: an?| the)? | \()"
_BY = r"(?:owned|operated|run)"
_DOES = r"(?:owns|owned|operates|operated|runs|ran)"
_STARTS = re.compile(
    rf"(?:^|[.!?;:] |\(|\n(?:[-*] )?|^[-*] |, (?:(?:and|but|while|whereas|so|though|although) )?|"
    rf"{_VALUE} (?:and|but|while|whereas) )(?:the )?$",
    re.IGNORECASE,
)
_ANOTHER_VALUE = re.compile(rf"(?:, (?:and )?| and ){_VALUE}")
_UNITLESS = re.compile(r"\d+(?:\.\d+)?")


class _Pair(NamedTuple):
    feature_id: str
    value: str
    facts: frozenset[str]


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


def _with_merged(ids: set[str], read: Read) -> set[str]:
    return ids | {
        fid
        for whole, merged in read.scope.items()
        for fid in (whole, *merged)
        if ids & {whole, *merged}
    }


def _holders(feature_id: str, read: Read) -> set[str]:
    own = _with_merged({feature_id}, read)
    joined: set[str] = set()
    for link in read.links.values():
        ends = {link["from_feature_id"], link["to_feature_id"]}
        if link["relation"] == "part_of" and link["status"] != "rejected" and ends & own:
            joined |= ends
    return _with_merged(own | joined, read)


def _shapes(facts: str) -> list[re.Pattern[str]]:
    fact = rf"(?P<fact>{facts})\b"
    shapes = (
        rf"{_SUBJECT}(?:{_IS}|:|,)? (?:also |both |still |an? (?:line|pipeline|section) )?(?P<by>{_BY}(?: and {_BY})?) by {_VALUES}",
        rf"{_VALUE_FIRST} (?P<by>{_DOES}) {_SUBJECT}(?!['’])(?! (?:is|was|has|had|by)\b)",
        rf"{_SUBJECT}{_IS_OR_HAS}(?:{fact} of )?{_VALUES}(?: (?P<after>{facts})\b)?",
        rf"(?:(?P<subject>{_THINGS})['’]s|its|the) {fact}(?:{_IS}|:| of)? {_VALUES}",
        rf"{fact} of {_SUBJECT}(?:{_IS}|:) {_VALUES}",
        rf"{_VALUE_FIRST}{_IS} (?:the {fact} of {_SUBJECT}|its (?P<after>{facts})\b)",
        rf"(?P<subject>{_THINGS}) by {_VALUES}",
        rf"{fact}: {_VALUES}",
    )
    return [re.compile(shape, re.IGNORECASE) for shape in shapes]


def _facts_said(match: re.Match[str], words: dict[str, str]) -> frozenset[str]:
    said = match.groupdict()
    named = {words[said[g].lower()] for g in ("fact", "after") if said.get(g)}
    by = (said.get("by") or "").lower()
    named |= {"owner"} if "own" in by else set()
    named |= {"operator"} if re.search(r"operat|run|ran", by) else set()
    return frozenset(named & _bound_facts())


def _subjects(match: re.Match[str], things: dict[str, list[str]], read: Read) -> list[str]:
    said = re.findall(_THING, match.groupdict().get("subject") or "", re.IGNORECASE)
    if said:
        ids = [things.get(word.lower(), []) for word in said]
        return [i[0] for i in ids if len(i) == 1] if all(ids) else []
    asked = read.asked_about or []
    if len(asked) != 1:
        return []
    before = re.findall(_THING, match.string[: match.start()])
    others = {fid for word in before for fid in things.get(word, [])} - {asked[0]}
    return [] if others else asked


def _pairs(text: str, read: Read, values: dict[str, list[Json]]) -> Iterator[_Pair]:
    words = value_rules.fact_words(read.network)
    names = {name: ids for name, ids in things_named(read).items() if name not in values}
    text = value_rules.units_as_stored(QUOTED.sub(" ", text))
    text, said = marked(text, {**dict.fromkeys(names, "thing"), **dict.fromkeys(values, "value")})
    things = {word: names[name] for word, name in said.items() if name in names}
    for shape in _shapes(value_rules.words_pattern(words)):
        for match in shape.finditer(text):
            if not _STARTS.search(text[: match.start()]):
                continue
            subjects = _subjects(match, things, read)
            stated = [said[v] for v in re.findall(_VALUE, match.group("values")) if v in said]
            if len(subjects) > 1 and (len(stated) > 1 or _ANOTHER_VALUE.match(text, match.end())):
                continue
            facts = _facts_said(match, words)
            for value in stated:
                if facts or not _UNITLESS.fullmatch(value):
                    yield from (_Pair(fid, value, facts) for fid in subjects)


def _said_together(pair: _Pair, read: Read) -> bool:
    names = (feature_name(read.features[pair.feature_id]), short_id(pair.feature_id))
    return any(
        pair.value in line and any(n in line for n in names)
        for item in (*read.worked.values(), *read.leads.values())
        for line in re.split(r";|\n|\.\s", item["text"])
    )


def misplaced(text: str, read: Read) -> list[str]:
    values = _values(read)
    found: list[str] = []
    for pair in _pairs(text, read, values):
        if pair.feature_id not in read.features:
            continue
        holders = _holders(pair.feature_id, read)
        held = {c["attribute_key"] for c in values[pair.value] if c["feature_id"] in holders}
        if not held:
            if not _said_together(pair, read):
                name = feature_name(read.features[pair.feature_id])
                found.append(f"{pair.value} was read of something else, not of {name}")
        elif pair.facts - held:
            found.append(
                f"{pair.value} was read as the {' and '.join(sorted(held))}, "
                f"not the {' and '.join(sorted(pair.facts - held))}"
            )
    return list(dict.fromkeys(found))
