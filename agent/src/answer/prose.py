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

from src.answer import binding, echoed, unknowns
from src.answer.render import Read, feature_name, period_words, source_of, value_words
from src.clients import value_rules
from src.clients.store_client import objects_in
from src.json_types import Json
from src.prompts.system import SYSTEM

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
        "state",
        "status",
        "end",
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
        "check",
        "location",
        "waiting",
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
    r"read_context|read_feature|sections_together|line_sections|find_sections|"
    r"find_lines|find_nearby|traced as gone)\b",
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


_ALSO_COLOURED_BY = frozenset(
    ["state", "length", "line", "pipeline", "edition", "map", "year", "first", "last", "tracer"]
)
_NOT_A_FACT = frozenset(["map", "section", "sections", "network"])
_STANDS_FOR = frozenset(["it", "that", "this", "them", "those"])


def _says_wrongly_cannot(text: str, read: Read) -> bool:
    known = {
        word for words in value_rules.fact_words(read.network) for word in words.split()
    } | _ALSO_COLOURED_BY
    asked = set(re.findall(r"[a-z]+", read.words.lower()))
    for match in _SAYS_CANNOT.finditer(text):
        by = re.match(r"[^.;\n]*?\bby (?:the |its |their )?([a-z]+)", text[match.start() :].lower())
        named = {by.group(1)} if by else set[str]()
        if named & _STANDS_FOR:
            before = text[: match.start()].lower()
            named = set(re.findall(r"\b(?:no|an?|the) ([a-z]+)", before)) & asked - _NOT_A_FACT
        if not named or named & known or not named <= asked:
            return True
    return False


def _counts_what_it_lists(text: str, word: str, n: int, known: set[str]) -> bool:
    for match in re.finditer(rf"\b{word}\b", text, re.IGNORECASE):
        line, _, below = text[match.start() :].partition("\n")
        items = 0
        for listed in below.split("\n"):
            if not listed.startswith("- "):
                break
            items += 1
        if line.rstrip().endswith(":") and items == n:
            continue
        if re.search(r"\bother $", text[: match.start()], re.IGNORECASE) and str(n + 1) in known:
            continue
        named = re.match(rf"{word}(?: [\w-]+){{1,3}}, ([^.;:\n]+?),? and ", line, re.IGNORECASE)
        if named is None or len(named.group(1).split(", ")) + 1 != n:
            return False
    return True


def _without_months_read(text: str, read: Read) -> str:
    held = {
        date
        for claim in read.claims.values()
        for date in re.findall(r"\d{4}-\d{2}(?:-\d{2})?", str(claim.get("valid_edtf") or ""))
    }
    return re.sub(
        r"\b(\d{4})-\d{2}(?:-\d{2})?\b",
        lambda m: m.group(1) if m.group() in held else m.group(),
        text,
    )


_SCREEN = frozenset(
    ["colour", "colouring", "filter", "filtering", "select", "selecting"]
    + ["group", "grouping", "sort", "sorting", "zoom", "zooming"]
)

_ORDINARY_WORDS = frozenset(re.findall(r"\b[a-z]+\b", SYSTEM)) | {
    "bars",
    "donut",
    "pie",
}


def _names_beyond(text: str, held: str, network: str | None) -> list[str]:
    lowered = held.lower()
    labels = _COMMON | _SCREEN | {word.split()[0] for word in value_rules.fact_words(network)}
    names: list[str] = []
    for found_name in re.finditer(r"\b[A-Z][A-Za-z&'-]*", text):
        bare = found_name.group().removesuffix("'s")
        if len(bare) < 2 or bare in held or bare.lower() in _ALWAYS:
            continue
        # A word that only opens a sentence, a line or a label is an ordinary word when
        # it is one: "Section 1a2b…", "Known:", "Together they…". A name is not.
        opens = re.search(
            r"(^(?:- )?|[.!?:][\"”’')\]]*\s+|\n\s*(?:- )?)$", text[: found_name.start()]
        )
        ordinary = bare.lower() in labels or re.search(rf"\b{re.escape(bare.lower())}\b", lowered)
        if opens and (ordinary or (bare[1:].islower() and bare.lower() in _ORDINARY_WORDS)):
            continue
        names.append(bare)
    return list(dict.fromkeys(names))


_LINES = r"(?:pipelines?|lines?)"
_LINE_ABSENCE = re.compile(
    rf"(?<!\bin )\b(?:no|zero|0|without) (?:drawn |mapped |recorded |named )?{_LINES}\b"
    r"(?! (?:name|owner|operator)\b)"
    rf"|(?:\bnot|n['’]t) (?:\w+ ){{0,3}}?any (?:drawn |mapped |recorded |named )?{_LINES}\b"
    rf"|(?:\bnot|n['’]t) (?:have|show|list|record|contain) {_LINES}\b"
    rf"|\bthere (?:is not|isn['’]t) a {_LINES}\b"
    rf"|\b{_LINES} (?:are|were|is|was) "
    r"(?:absent|missing|not (?:drawn|shown|mapped|recorded|present))\b"
    rf"|\b{_LINES} (?:aren|weren|isn|wasn)['’]t (?:drawn|shown|mapped|recorded|present)\b"
    rf"|\b{_LINES} (?:do|does) not exist\b",
    re.IGNORECASE,
)
_NETWORK_ABSENCE = re.compile(
    rf"(?:the network has (?:no|zero|0) {_LINES}"
    rf"|there are (?:no|zero|0) {_LINES} in the network)\.?",
    re.IGNORECASE,
)


_NO_PIPELINES_FOR_OWNER = re.compile(r"Pipelines owned by (.+): 0 of the \d+ in the network\.")


def _unsupported_line_absence(text: str, read: Read) -> bool:
    counts = [item["text"] for item in read.worked.values() if item.get("what") == "network"]
    for count in counts:
        if match := _NO_PIPELINES_FOR_OWNER.fullmatch(count):
            owner = re.escape(match[1])
            text = re.sub(
                rf"(?:^|(?<=[.!?])\s+)no {_LINES} (?:is|are) owned by {owner}"
                r"(?=\.?(?:$|, but\b|[;!?]|\.\s))",
                "",
                text,
                flags=re.IGNORECASE,
            )
    if not _LINE_ABSENCE.search(text):
        return False
    # The linked-line count supports its own network scope only. A cut count includes a warning.
    return not (
        _NETWORK_ABSENCE.fullmatch(text.strip())
        and "The network has 0 pipelines, 0 of them only proposed." in counts
        and not any(feature.get("kind") == "line" for feature in read.features.values())
    )


def problems(text: str, read: Read, n: int = 1) -> list[str]:
    """What an answer in the model's own words says that was not read, or says in a way
    that goes beyond it."""
    where = f"statement {n}"
    held = material(read)
    found: list[str] = []
    if _says_wrongly_cannot(text, read):
        found.append(
            f"{where}: Studio can filter, select, colour and open; never say it cannot. "
            "Find the set with find_sections and code offers it"
        )
    own_words = _without_quotations_read(text, held)
    if _unsupported_line_absence(own_words, read):
        found.append(
            f"{where}: the absence of lines goes beyond what was read; describe what was drawn "
            "or report the lookup result in its own scope"
        )
    for word in dict.fromkeys(w.lower() for w in _overclaims(own_words)):
        found.append(
            f"{where}: {word!r} goes beyond what was read: lines drawn touching do not "
            'prove pipes joined, and a map year is never a build date; say "shown '
            'earlier", "drawn touching", "first shown on"'
        )
    for word in dict.fromkeys(w.lower() for w in _INTERNAL.findall(text)):
        found.append(f"{where}: {word!r} is a word of the system, not the reviewer's")
    known = _numbers(echoed.without_codes(held))
    for number in sorted(_numbers(_without_months_read(echoed.without_codes(text), read)) - known):
        found.append(f"{where}: the number {number} is in nothing that was read")
    for word, digits in _NUMBER_WORDS.items():
        said = word not in ("zero", "one") and re.search(rf"\b{word}\b", text, re.IGNORECASE)
        if (
            said
            and digits not in known
            and not _counts_what_it_lists(text, word, int(digits), known)
        ):
            found.append(f"{where}: {word!r} ({digits}) is in nothing that was read")
    for code in set(re.findall(r"\b[0-9a-f]{8}\b", text)):
        if code not in held:
            found.append(f"{where}: the code {code} is in nothing that was read")
    for quoted in _QUOTATION.findall(text):
        if quoted not in held:
            found.append(f"{where}: a quotation is in nothing that was read: {quoted[:50]!r}")
    for bare in _names_beyond(text, held, read.network):
        found.append(f"{where}: the name {bare!r} is in nothing that was read")
    found += [f"{where}: {problem}" for problem in echoed.only_asked(text, read, _returned(read))]
    for size in echoed.sizes_not_read(text, held):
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
    stated = [(claim, value_words(claim).rstrip(".")) for claim in claims_said(text, read)]
    accepted = {(c["attribute_key"], value) for c, value in stated if c["status"] == "accepted"}
    for claim, value in stated:
        settled = (claim["attribute_key"], value) in accepted
        if claim["status"] == "candidate" and not settled and "propos" not in text.lower():
            found.append(f"{where}: {value} is only proposed, and must be said as proposed")
        if claim["status"] == "rejected" and not settled and "reject" not in text.lower():
            found.append(f"{where}: {value} was rejected, and must be said as rejected")
    for attribute in unknowns.held_but_said_unknown(text, read):
        found.append(f"{where}: an accepted {attribute} was read; it is not unknown")
    return found
