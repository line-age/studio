import re

from src.answer.marking import QUOTED
from src.answer.render import Read
from src.clients import value_rules

_CODE = re.compile(r"\b[0-9a-f]{8}\b")
_CLAUSE_ENDS = re.compile(
    r"[.!?](?=\s+[A-Z\d])|;|\n|, (?:but|and|so|though|although|while|yet|whereas)\b|\bbut\b"
)
_NOT_CLAIMED = re.compile(
    r"\b(?:not|no|none|never|nothing|nobody|neither|nor|cannot|unlike|without|whether|if|"
    r"asked|searched|looked|rather than|instead of)\b|n['’]t\b",
    re.IGNORECASE,
)
_NAME = r"[A-Z][\w&'’-]*(?: (?:[A-Z&][\w&'’-]*))*"
_NAMED_AS_A_FACT = re.compile(
    rf"\b(?:(?:owned|operated|run) by|(?:owner|operator|name) (?:is|was)|(?:is|was)(?: called| named)?|"
    rf"(?:line|pipeline|section) of|(?:lies?|runs?|is|are|was|were) (?:\w+ )?in) (?:the )?(?P<after>{_NAME})|"
    rf"(?P<before>{_NAME})\.? (?:owns|owned|operates|operated|runs|ran)\b"
)
_YEAR_AS_A_FACT = re.compile(r"[\w.,] (?:in|from) (?:\w+ )?(\d{4})\b")
_BOUND = re.compile(
    r"\b(?:than|over|under|above|below|least|most|between|up to|exactly) $", re.IGNORECASE
)


def without_codes(text: str) -> str:
    return _CODE.sub(" ", text)


def _sizes() -> re.Pattern[str]:
    units: set[str] = set()
    for rule in value_rules.RULES.values():
        named: list[str] = rule.get("units") or []
        units.update(named)
    listed = "|".join(sorted(re.escape(unit) for unit in units))
    return re.compile(rf"(?<![\w.])(\d+(?:\.\d+)?) ({listed})\b")


def _words_of(text: str) -> set[str]:
    return set(re.findall(r"[A-Za-z][\w&'’-]*", text))


def only_asked(text: str, read: Read, returned: str) -> list[str]:
    asked = value_rules.units_as_stored(re.sub(r"(?<=\d)[\"”]", " in", without_codes(read.words)))
    returned = value_rules.units_as_stored(without_codes(returned))
    new_words = _words_of(asked) - _words_of(returned)
    new_years = set(re.findall(r"\b\d{4}\b", asked)) - set(re.findall(r"\b\d{4}\b", returned))
    sizes = _sizes()
    new_sizes = set(sizes.findall(asked)) - set(sizes.findall(returned))
    echoed: list[str] = []
    for clause in _CLAUSE_ENDS.split(value_rules.units_as_stored(QUOTED.sub(" ", text))):
        claimed = _NOT_CLAIMED.split(clause)[0]
        for match in _NAMED_AS_A_FACT.finditer(claimed):
            name = match.group("after") or match.group("before")
            if any(word.removesuffix("'s") in new_words for word in name.split()):
                echoed.append(name)
        echoed += [y for y in _YEAR_AS_A_FACT.findall(claimed) if y in new_years]
        for match in sizes.finditer(claimed):
            if match.groups() in new_sizes and not _BOUND.search(claimed[: match.start()]):
                echoed.append(match.group())
    return [
        f"{said} is only in the person's question: nothing that was read says it"
        for said in dict.fromkeys(echoed)
    ]


def sizes_not_read(text: str, held: str) -> list[str]:
    sized = "|".join(value_rules.fact_label(k).lower() for k in value_rules.quantities(None))
    follows = re.compile(
        rf"\.?(?:\s*$|\s*[,;)\n]|\s+(?:pipe|{sized}|and|or|wide|line|section)\b)|\.\s"
    )
    sizes = _sizes()
    held = value_rules.units_as_stored(re.sub(r"(?<=\d)[\"”]", " in", held))
    text = value_rules.units_as_stored(text)
    read = set(sizes.findall(held))
    said = [m for m in sizes.finditer(text) if follows.match(text, m.end())]
    return list(dict.fromkeys(m.group() for m in said if m.groups() not in read))
