"""An answer the model writes in its own words, checked against what was read.

The model is free in how it says a thing. It is not free in what it says: every number,
name, code and quotation in its text must be found in what the tools returned in this
turn (claims with their values, dates and sources, and what code worked out), or in the
person's own question. Words that turn a clue into a fact stay refused, and so do the
system's own words. What was only proposed must be said as proposed.

This replaces "code writes every sentence": the tools hold the facts, the model does the
telling, and this check is what keeps the telling true.
"""

import re

from src.answer import binding
from src.answer.render import Read, feature_name, period_words, source_of, value_words
from src.clients import value_rules
from src.clients.store_client import objects_in
from src.json_types import Json

# Words that open a sentence or are ordinary capitalised words: never a name to check.
# Capitalised wherever they stand, and never a name to check.
_ALWAYS = frozenset(
    [
        "i",
        "studio",
        "agent",
        "edit",
        "unknown",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
        "january",
        "february",
        "march",
        "april",
        "may",
        "june",
        "july",
        "august",
        "september",
        "october",
        "november",
        "december",
    ]
)
# Ordinary words that may open a sentence, a line or a label.
_COMMON = frozenset(
    [
        "last",
        "lastly",
        "next",
        "second",
        "third",
        "very",
        "a",
        "an",
        "and",
        "all",
        "also",
        "although",
        "another",
        "any",
        "as",
        "at",
        "because",
        "both",
        "but",
        "by",
        "each",
        "either",
        "every",
        "fifth",
        "finally",
        "first",
        "fourth",
        "for",
        "from",
        "here",
        "how",
        "however",
        "if",
        "in",
        "it",
        "its",
        "later",
        "many",
        "most",
        "much",
        "neither",
        "no",
        "nobody",
        "none",
        "not",
        "nothing",
        "of",
        "on",
        "one",
        "only",
        "or",
        "other",
        "others",
        "per",
        "since",
        "so",
        "some",
        "that",
        "the",
        "their",
        "then",
        "there",
        "these",
        "they",
        "this",
        "those",
        "to",
        "today",
        "together",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
        "nine",
        "ten",
        "what",
        "when",
        "where",
        "which",
        "while",
        "who",
        "whose",
        "why",
        "with",
        "yes",
        "you",
        "known",
        "proposed",
        "different",
        "same",
        "section",
        "sections",
        "pipeline",
        "pipelines",
        "source",
        "sources",
        "map",
        "maps",
        "line",
        "lines",
        "town",
        "towns",
        "length",
        "look",
        "according",
        "along",
        "among",
        "between",
        "near",
        "about",
        "across",
    ]
)
_NUMBER_WORDS = {
    w: str(n)
    for n, w in enumerate(
        [
            "zero",
            "one",
            "two",
            "three",
            "four",
            "five",
            "six",
            "seven",
            "eight",
            "nine",
            "ten",
            "eleven",
            "twelve",
            "thirteen",
            "fourteen",
            "fifteen",
            "sixteen",
            "seventeen",
            "eighteen",
            "nineteen",
            "twenty",
        ]
    )
}
_NEVER = re.compile(
    r"\b(connected|connects|connecting|joined|joins|built|constructed|completed|laid|"
    r"serves|served|supplies|supplied|older|oldest|newer|opened|dates from)\b",
    re.IGNORECASE,
)
_INTERNAL = re.compile(
    r"\b(store|stored|printing|printings|candidate|candidates|handle|part_of|same_as|"
    r"read_context|read_feature|sections_together|pipeline_sections|find_sections|"
    r"find_pipelines|find_nearby|traced as gone)\b",
    re.IGNORECASE,
)


def _lacks(network: str | None) -> re.Pattern[str]:
    facts = "|".join(
        re.escape(value_rules.fact_label(k).lower()) for k in value_rules.stated_facts(network)
    )
    return re.compile(
        rf"\bno (?:known |recorded |accepted )?({facts})\b|"
        rf"\b({facts})(?: is| are)? (?:not known|unknown|not recorded)\b",
        re.IGNORECASE,
    )


# A word that denies what follows it in the same clause: "do not prove the pipes joined"
# and "no source says when it was built" say what the refused words would claim is not
# known, which is what the check asks for.
_DENIES = re.compile(r"\b(not|never|no|nothing|nor|cannot)\b|n't\b", re.IGNORECASE)
_DENIAL_REACH = 14  # words between the denial and the refused word, within one clause


_CLAUSE_ENDS = re.compile(r"[.;:!?]|, (?:but|and|so|though|although|while|yet|whereas)\b|\bbut\b")
_QUOTATION = re.compile(r"[\"“]([^\"”]{3,})[\"”]")


def _without_quotations_read(text: str, held: str) -> str:
    return _QUOTATION.sub(lambda m: " " if m.group(1) in held else m.group(0), text)


def _overclaims(text: str) -> list[str]:
    """The refused words the text says as facts: not those a denial before them, in the
    same clause, takes back."""
    said: list[str] = []
    for match in _NEVER.finditer(text):
        clause = re.split(_CLAUSE_ENDS, text[: match.start()])[-1]
        words = clause.split()[-(_DENIAL_REACH + 1) :]
        if not _DENIES.search(" ".join(words)):
            said.append(match.group())
    return said


def _numbers(text: str) -> set[str]:
    return {n.replace(",", "") for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)}


def material(read: Read) -> str:
    """Everything the tools returned this turn, as text: where a value may come from."""
    return "\n".join((read.words, _returned(read)))


def _returned(read: Read) -> str:
    parts: list[str] = []
    for feature in read.features.values():
        parts.append(feature_name(feature))
    for claim in read.claims.values():
        for words in (value_words, period_words, source_of):
            try:
                said = words(claim)
            except Exception:  # noqa: BLE001 - a claim with no words adds none
                said = None
            if said:
                parts.append(str(said))
        for citation in objects_in(claim, "citations"):
            parts += [str(citation.get(k) or "") for k in ("locator", "quote", "source_title")]
    for item in (*read.worked.values(), *read.leads.values()):
        parts.append(item["text"])
        values: Json = item.get("values") or {}
        parts += [str(v) for v in values.values()]
    return "\n".join(parts)


def _value(claim: Json) -> str | None:
    try:
        return value_words(claim)
    except Exception:  # noqa: BLE001 - a claim with no value in words states none
        return None


def claims_said(text: str, read: Read) -> list[Json]:
    """The claims whose value the text states: what the answer rests on."""
    said: list[Json] = []
    for claim in read.claims.values():
        if claim["attribute_key"] == "route":
            continue
        value = _value(claim)
        if value and value.rstrip(".") in text:
            said.append(claim)
    return said


# Saying Studio cannot do what it does: filter, select, colour or open. Seen live
# (2026-12-14): "I can't filter the map itself, but I can list sections by owner".
_SAYS_CANNOT = re.compile(
    r"\b(?:can(?:no|')t|can not|unable to|not able to)\s+(?:\w+\s+){0,2}?"
    r"(?:filter|select|colou?r|highlight|open)\b",
    re.IGNORECASE,
)


def _names_beyond(text: str, held: str) -> list[str]:
    lowered = held.lower()
    names: list[str] = []
    for found_name in re.finditer(r"\b[A-Z][A-Za-z&'-]*", text):
        bare = found_name.group().removesuffix("'s")
        if len(bare) < 2 or bare in held or bare.lower() in _ALWAYS:
            continue
        # A word that only opens a sentence, a line or a label is an ordinary word when
        # it is one: "Section 1a2b…", "Known:", "Together they…". A name is not.
        opens = re.search(r"(^|[.!?:][\"”’')\]]*\s+|\n\s*(?:- )?)$", text[: found_name.start()])
        ordinary = bare.lower() in _COMMON or re.search(rf"\b{re.escape(bare.lower())}\b", lowered)
        if not (opens and ordinary):
            names.append(bare)
    return list(dict.fromkeys(names))


def _only_asked(text: str, read: Read) -> list[str]:
    returned = _returned(read)
    asked = f"{read.words}\n{returned}"
    known = _numbers(binding.without_codes(returned))
    echoed: list[str] = []
    for sentence in binding.sentences(_QUOTATION.sub(" ", text)):
        if binding.denies(sentence):
            continue
        beyond = set(_names_beyond(sentence, asked))
        echoed += [
            name
            for name in _names_beyond(sentence, returned)
            if name not in beyond and re.search(rf"[\w,] {re.escape(name)}\b", read.words)
        ]
        numbers = _numbers(binding.without_codes(sentence)) - known
        echoed += sorted(numbers & _numbers(read.words))
    return [
        f"{said} is only in the person's question: nothing that was read says it"
        for said in dict.fromkeys(echoed)
    ]


def problems(text: str, read: Read, n: int = 1) -> list[str]:
    """What an answer in the model's own words says that was not read, or says in a way
    that goes beyond it."""
    where = f"statement {n}"
    held = material(read)
    found: list[str] = []
    if _SAYS_CANNOT.search(text):
        found.append(
            f"{where}: Studio can filter, select, colour and open; never say it cannot. "
            "Find the set with find_sections and code offers it"
        )
    for word in dict.fromkeys(w.lower() for w in _overclaims(_without_quotations_read(text, held))):
        found.append(
            f"{where}: {word!r} goes beyond what was read: lines drawn touching do not "
            'prove pipes joined, and a map year is never a build date; say "shown '
            'earlier", "drawn touching", "first shown on"'
        )
    for word in dict.fromkeys(w.lower() for w in _INTERNAL.findall(text)):
        found.append(f"{where}: {word!r} is a word of the system, not the reviewer's")
    known = _numbers(binding.without_codes(held))
    for number in sorted(_numbers(binding.without_codes(text)) - known):
        found.append(f"{where}: the number {number} is in nothing that was read")
    for word, digits in _NUMBER_WORDS.items():
        said = word not in ("zero", "one") and re.search(rf"\b{word}\b", text, re.IGNORECASE)
        if said and digits not in known:
            found.append(f"{where}: {word!r} ({digits}) is in nothing that was read")
    for code in set(re.findall(r"\b[0-9a-f]{8}\b", text)):
        if code not in held:
            found.append(f"{where}: the code {code} is in nothing that was read")
    for quoted in _QUOTATION.findall(text):
        if quoted not in held:
            found.append(f"{where}: a quotation is in nothing that was read: {quoted[:50]!r}")
    for bare in _names_beyond(text, held):
        found.append(f"{where}: the name {bare!r} is in nothing that was read")
    found += [f"{where}: {problem}" for problem in _only_asked(text, read)]
    for size in binding.sizes_not_read(text, held):
        found.append(f"{where}: the size {size} is in nothing that was read")
    found += [f"{where}: {problem}" for problem in binding.misplaced(text, read)]
    # What is only worked out from the drawn line is said as that.
    towns = [
        town.strip()
        for item in read.worked.values()
        if "today's towns" in item["text"].lower()
        for town in re.split(r",| and ", item["text"].split(":")[-1].rstrip("."))
    ]
    if any(t and t in text for t in towns) and not re.search(r"\btoday", text, re.IGNORECASE):
        found.append(f"{where}: say the towns are today's: no source names them")
    if re.search(r"\b(km|miles)\b", text) and "drawn" not in text.lower():
        found.append(f'{where}: a length is "as drawn": it is measured on the map')
    # A value only proposed, or turned down, is said as that.
    for claim in claims_said(text, read):
        value = value_words(claim).rstrip(".")
        settled = any(
            c["status"] == "accepted"
            and c["attribute_key"] == claim["attribute_key"]
            and value_words(c).rstrip(".") == value
            for c in claims_said(text, read)
        )
        if claim["status"] == "candidate" and not settled and "propos" not in text.lower():
            found.append(f"{where}: {value} is only proposed, and must be said as proposed")
        if claim["status"] == "rejected" and not settled and "reject" not in text.lower():
            found.append(f"{where}: {value} was rejected, and must be said as rejected")
    # "No owner is known" only where none is.
    asked = read.asked_about or []
    named = value_rules.fact_words(read.network)
    for lacking in _lacks(read.network).finditer(text):
        attribute = named[(lacking.group(1) or lacking.group(2)).lower()]
        holders = {h for fid in asked for h in (fid, *read.scope.get(fid, []))}
        if len(asked) == 1 and any(
            c["feature_id"] in holders
            and c["attribute_key"] == attribute
            and c["status"] == "accepted"
            for c in read.claims.values()
        ):
            found.append(f"{where}: an accepted {attribute} was read; it is not unknown")
    return found
