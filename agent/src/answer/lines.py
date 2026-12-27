import logging
import re
from collections.abc import Iterable
from functools import cached_property
from itertools import pairwise
from typing import Literal, NamedTuple

from src.answer.binding import claims_by_value, holders
from src.answer.marking import QUOTED, things_named
from src.answer.render import (
    BY_HAND,
    Read,
    Unfillable,
    citation_of,
    holder,
    period_words,
    ref_to,
    source_of,
    value_words,
)
from src.answer.schemas import Answer, Line, Piece, Ref, Statement
from src.clients import value_rules
from src.json_types import Json

_log = logging.getLogger(__name__)

SENTENCES = frozenset(["answer", "fact", "unknown", "worked_out", "lead"])

_ITEM = "- "
_SENTENCE_ENDS = re.compile(r"(?:(?<=[.!?])|(?<=[.!?][\"”]))\s+(?=[A-Z\"“])|(?=; )")
_YEAR = re.compile(r"\b(?:1[789]|20)\d{2}\b")
_FIRST_MAP = tuple(
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\bfirst (?:map|shown|drawn|appears|seen)\b[^.;\n]*?\b(?P<map>(?P<year>\d{4}) (?:\w+ )?map)\b",
        r"\b(?P<map>(?P<year>\d{4}) (?:\w+ )?map) is the first\b",
    )
)
_NAMING = re.compile(r"\b(?:name|named|called)\b[^.;\n]{0,12}$", re.IGNORECASE)
_INCHES_END = r"(?=\s*(?:[.,;:()?!]|$)|\s+(?:and|or|for|as|by|with|pipe|wide)\b)"
_VERBS = {
    "own": re.compile(r"\b(?:owns|owned)\b", re.IGNORECASE),
    "operate": re.compile(r"\b(?:operates|operated|runs|ran|run)\b", re.IGNORECASE),
}
_FACT_OF = {"own": "owner", "operate": "operator"}
_DOES = re.compile(
    r",?\s+(?:also\s+|both\s+)?(?:(owns|owned)|(operates|operated|runs|ran))\b", re.IGNORECASE
)
_DONE_BY = re.compile(r"(?:(owned)|(operated|run)) by (?:the )?$", re.IGNORECASE)
_BOTH_BEFORE = re.compile(
    r"\b(?:owner(?:,| and) (?:the )?operator|operator(?:,| and) (?:the )?owner|owned and (?:operated|run) by"
    r"|(?:operated|run) and owned by)\b[^.;]{0,24}$",
    re.IGNORECASE,
)
_BOTH_AFTER = re.compile(
    r"\s+(?:owns and (?:runs|operates)|(?:runs|operates) and owns"
    r"|(?:is|was) (?:its |the |both )*(?:owner and (?:the )?operator|operator and (?:the )?owner))\b",
    re.IGNORECASE,
)
_IS_ITS = re.compile(r"\s+(?:is|was)\b[^.;,]{0,40}?\b(owner|operator)\b", re.IGNORECASE)
_STATE = re.compile(r"\b(propos|reject)\w*", re.IGNORECASE)
_STATE_AFTER = re.compile(
    r"(?:,| (?:is|was|were))(?: only| also)? (?:propos|reject)", re.IGNORECASE
)
_STATE_BEFORE = re.compile(r"\b(?:propos|reject)\w*\b[^,;.]{0,30}$", re.IGNORECASE)
_STATES = {"propos": "candidate", "reject": "rejected"}
_OPENS_A_CLAUSE = re.compile(
    r"(?:^(?:(?:yes|no), )?|[,;] (?:(?:and|but|while|whereas) )?)(?:the )?(?:(\w+) of (?:the )?)?$",
    re.IGNORECASE,
)
_PLAIN = frozenset(
    [
        "is",
        "was",
        "are",
        "were",
        "has",
        "had",
        "have",
        "the",
        "its",
        "a",
        "an",
        "as",
        "at",
        "by",
        "of",
        "on",
        "in",
        "with",
        "also",
        "only",
        "still",
        "both",
        "known",
        "recorded",
        "accepted",
        "proposed",
        "rejected",
        "shown",
        "owned",
        "operated",
        "run",
        "owner",
        "operator",
        "owns",
        "operates",
        "runs",
        "values",
        "value",
        "two",
        "three",
        "it",
        "this",
        "section",
        "yes",
        "no",
        "from",
        "since",
        "to",
        "until",
        "around",
        "about",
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
_WORD = re.compile(r"[^\W\d_]+")
_CLAUSE_EDGE = re.compile(r"[,;:()]|\b(?:and|but|while|whereas)\b", re.IGNORECASE)
_LIST_ENDS = re.compile(r"\s*(?:[.,;:)?!]|$)|\s+and\s+$")
_ANOTHER = re.compile(
    r"\b(?:near\w*|clos\w+|other\w*|another|next|neighbou?r\w*|touch\w*|traces?|whose|beside"
    r"|north\w*|south\w*|east\w*|west\w*|former|latter|second|third"
    r"|the (?!same\b)\w+ (?:sections?|lines?|pipelines?)|the first(?! (?:map|shown|to))"
    r"|(?<!all )(?:an?|one|two|three|some|any|which|each) (?:\w+ )?(?:sections?|lines?|pipelines?))\b",
    re.IGNORECASE,
)
_THE_PIPELINE = re.compile(r"\b(?:pipe)?lines?\b", re.IGNORECASE)
_DATE = (
    r"(?:,? \(?(?:as of |in |by |from |since |for |dated )?"
    r"(?:(?:January|February|March|April|May|June|July|August|September|October|November"
    r"|December) )?(?:1[789]|20)\d{2}(?:-\d{2})?(?: to \d{4})?\)?(?!\w| (?:\w+ )?map\b))"
)
_AND_ITS_DATE = re.compile(rf"{_DATE}?")
_MAP_YEAR = re.compile(r"\b\d{4} (?:\w+ )?(?:maps?|editions?|printings?)\b")
_OPENING_DATE = re.compile(r"In (?:[A-Z][a-z]+ )?\d{4},? ")
_NOT_DECIDED = r"(?:,(?: proposed,)? not decided yet)"
_ASIDE = re.compile(rf"{_DATE}|{_NOT_DECIDED}")
_SAYS_MORE = re.compile(r"[\d,;:()\"“]|\b(?:and|but|or|while|which|same)\b", re.IGNORECASE)
_FOR = re.compile(r"[\s,]*(?:and[\s,]*)*(?:\(?(?:in |by |since )?\d{4}\)?,?)?\s*for (?:both )?")
_STATE_WORDS = re.compile(r"\b(?:(?P<unknown>unknown)|(?P<proposed>proposed))\b", re.IGNORECASE)
_QUOTED_WORDS = 4


class _Span(NamedTuple):
    start: int
    end: int
    kind: str
    name: str = ""


class _Said(NamedTuple):
    text: str
    item: bool
    spans: list[_Span]
    lead: list[str]
    earlier: str


class _Numbers(NamedTuple):
    after: dict[int, list[int]]
    unclear: int


def add_lines(answer: Answer, read: Read) -> int:
    known = _Known(read)
    unclear = 0
    for statement in answer.statements:
        if statement.kind not in SENTENCES or not statement.text.strip():
            continue
        refs = _Refs(list(statement.refs), read)
        try:
            lines, missed = _lines_of(statement, known, refs)
        except Exception as error:  # noqa: BLE001 - the answer is checked: show it without lines
            _log.warning("an answer's lines were not made: %s", type(error).__name__)
            unclear += 1
            continue
        statement.lines, statement.refs = lines, refs.refs
        unclear += missed
    return unclear


class _Known:
    def __init__(self, read: Read) -> None:
        self.read = read
        self._held_by: dict[str, set[str]] = {}

    @cached_property
    def values(self) -> dict[str, list[Json]]:
        return claims_by_value(self.read, lambda fact: fact != "route")

    @cached_property
    def names(self) -> dict[str, str]:
        return {
            name.lower(): ids[0]
            for name, ids in things_named(self.read).items()
            if len(ids) == 1 and self.read.features[ids[0]].get("kind") in ("section", "line")
        }

    @cached_property
    def name_pattern(self) -> re.Pattern[str]:
        return re.compile(rf"(?<![\w-])(?:{_any(self.names)})(?![\w-])", re.IGNORECASE)

    @cached_property
    def value_pattern(self) -> re.Pattern[str]:
        inches = [value for value in self.values if value.endswith(" in")]
        others = [value for value in self.values if not value.endswith(" in")]
        return re.compile(
            rf"(?<![\w.])(?:(?:{_any(inches)}){_INCHES_END}|(?:{_any(others)}))(?!\w)"
        )

    @cached_property
    def fact_words(self) -> dict[str, str]:
        return value_rules.fact_words(self.read.network)

    @cached_property
    def fact_pattern(self) -> re.Pattern[str]:
        return re.compile(rf"\b(?:{_any(self.fact_words)})\b", re.IGNORECASE)

    @cached_property
    def asked(self) -> list[str]:
        return [fid for fid in self.read.asked_about or [] if fid in self.read.features]

    def holders(self, feature_id: str) -> set[str]:
        if feature_id not in self._held_by:
            self._held_by[feature_id] = holders(feature_id, self.read)
        return self._held_by[feature_id]


def _any(words: Iterable[str]) -> str:
    return value_rules.words_pattern(words) or r"(?!)"


class _Refs:
    def __init__(self, refs: list[Ref], read: Read) -> None:
        self.refs, self.read = refs, read

    def at(self, kind: Literal["claim", "feature"], thing: str) -> int:
        for n, ref in enumerate(self.refs):
            if ref.type == kind and ref.id == thing:
                return n
        self.refs.append(ref_to(kind, thing, self.read))
        return len(self.refs) - 1

    def sources(self, claims: Iterable[Json]) -> list[int]:
        by_source: dict[str, str] = {}
        for claim in claims:
            source = _source(claim)
            if source:
                by_source.setdefault(source, claim["id"])
        return [self.at("claim", claim_id) for claim_id in by_source.values()]


def _source(claim: Json) -> str | None:
    source = source_of(claim)
    return None if source is None or source.startswith(BY_HAND) else source


def _lines_of(statement: Statement, known: _Known, refs: _Refs) -> tuple[list[Line], int]:
    own_words = statement.kind == "answer"
    exact = {ref.id for ref in statement.refs if ref.type == "claim"}
    lines: list[Line] = []
    lead: list[str] = []
    earlier = ""
    unclear = 0
    for written in statement.text.split("\n"):
        if not written.strip():
            continue
        item = written.startswith(_ITEM)
        text = written.removeprefix(_ITEM)
        said = _Said(text, item, _spans(text, known, None if own_words else exact), lead, earlier)
        if not item:
            earlier = _around_the_spans(said, range(len(text)))
            lead = [span.name for span in said.spans if span.kind == "thing"]
        numbers = _numbers(said, known, refs) if own_words else _Numbers({}, 0)
        unclear += numbers.unclear
        lines.append(Line(item=item, pieces=_pieces(said, numbers.after, refs)))
    if not own_words:
        claims = [known.read.claims[i] for i in exact if i in known.read.claims]
        lines[-1].pieces[-1].sources = refs.sources(claims)
    return lines, unclear


def _spans(text: str, known: _Known, exact: set[str] | None) -> list[_Span]:
    quoted = [range(m.start(), m.end()) for m in QUOTED.finditer(text)]
    found: list[_Span] = []

    def take(span: _Span) -> None:
        if not any(span.start in quote for quote in quoted) and all(
            span.end <= other.start or span.start >= other.end for other in found
        ):
            found.append(span)

    for match in known.name_pattern.finditer(text):
        thing = known.names.get(match.group().lower())
        naming = match.group() in known.values and _NAMING.search(text[: match.start()])
        if thing and not (exact is None and naming):
            take(_Span(match.start(), match.end(), "thing", thing))
    if exact is None:
        for pattern in _FIRST_MAP:
            for match in pattern.finditer(text):
                take(_Span(match.start("map"), match.end("map"), "map", match.group("year")))
    for match in known.value_pattern.finditer(text):
        claims = known.values[match.group()]
        if exact is not None and not any(claim["id"] in exact for claim in claims):
            continue
        stop = text.startswith(".", match.end()) and any(
            value_words(claim).endswith(".") for claim in claims
        )
        take(_Span(match.start(), match.end() + stop, "value", match.group()))
    for match in _STATE_WORDS.finditer(text):
        take(_Span(match.start(), match.end(), str(match.lastgroup)))
    return sorted(found)


def _sentences(said: _Said) -> list[range]:
    out: list[range] = []
    start = 0
    for gap in _SENTENCE_ENDS.finditer(said.text):
        inside = any(s.start < gap.start() < s.end for s in said.spans if s.kind == "value")
        if not inside:
            out.append(range(start, gap.start()))
            start = gap.end()
    return [*out, range(start, len(said.text.rstrip()))]


def _numbers(said: _Said, known: _Known, refs: _Refs) -> _Numbers:
    unclear = 0
    after: dict[int, list[int]] = {}
    for sentence in _sentences(said):
        spans = [s for s in said.spans if s.start in sentence and s.kind in ("map", "value")]
        backed = [(span, _backing(said, sentence, span, known)) for span in spans]
        unclear += sum(claims is None for _, claims in backed)
        numbers = [
            (_number_at(said, sentence, span), refs.sources(claims or []))
            for span, claims in backed
        ]
        numbers += [
            (end, refs.sources(claims)) for end, claims in _quotes(said, sentence, known.read)
        ]
        after |= {end: sources for end, sources in numbers if sources}
    return _Numbers(after, unclear)


def _number_at(said: _Said, sentence: range, span: _Span) -> int:
    if span.kind == "map":
        return span.end
    rest = _ASIDE.sub("", said.text[span.end : sentence.stop])
    others = any(
        s.start in sentence and s.start >= span.end and s.kind in ("thing", "value", "map")
        for s in said.spans
    )
    if not others and not _SAYS_MORE.search(rest):
        return sentence.stop
    date = _AND_ITS_DATE.match(said.text, span.end, sentence.stop)
    return date.end() if date else span.end


def _quotes(said: _Said, sentence: range, read: Read) -> list[tuple[int, list[Json]]]:
    out: list[tuple[int, list[Json]]] = []
    for quote in QUOTED.finditer(said.text):
        words = quote.group()[1:-1].strip().rstrip(".")
        if quote.start() not in sentence or len(words.split()) < _QUOTED_WORDS:
            continue
        whole = re.compile(rf"(?<!\w){re.escape(words)}(?!\w)")
        claims = [
            claim
            for claim in read.claims.values()
            if whole.search(str((citation_of(claim) or {}).get("quote") or ""))
        ]
        if len({_source(claim) for claim in claims}) == 1:
            out.append((quote.end(), claims))
    return out


def _backing(said: _Said, sentence: range, span: _Span, known: _Known) -> list[Json] | None:
    if span.kind == "map":
        return _first_map(said, sentence, span, known)
    claims = known.values[span.name]
    held = [_held_by(fid, claims, known) for fid in _subjects(said, sentence, span, known)]
    if held and all(held):
        own = [_agreeing(said, sentence, span, claims, known) for claims in held]
        if all(own):
            return list({claim["id"]: claim for claims in own for claim in claims}.values())
        return None
    if len({_source(claim) for claim in claims}) > 1:
        return None
    return _agreeing(said, sentence, span, claims, known) or None


def _agreeing(
    said: _Said, sentence: range, span: _Span, claims: list[Json], known: _Known
) -> list[Json]:
    states = _states_said(said, sentence, span)
    claims = [claim for claim in claims if claim["status"] in states]
    facts = _facts_said(said, sentence, span, known)
    claims = [claim for claim in claims if not facts or claim["attribute_key"] in facts]
    claims = _of_the_date_said(said, sentence, span, claims)
    held = {claim["attribute_key"] for claim in claims}
    if len(facts) > 1 and held != facts:
        return []
    several = len(held) > 1 and not facts
    return [] if several and len({_source(claim) for claim in claims}) > 1 else claims


def _first_map(said: _Said, sentence: range, span: _Span, known: _Known) -> list[Json] | None:
    read = known.read
    shown = [
        read.claims[claim_id]
        for item in read.worked.values()
        if item["what"] == "first_edition" and item["values"].get("year") == span.name
        for claim_id in item["rests_on"]
        if claim_id in read.claims
    ]
    held = [
        [c for c in shown if holder(c["feature_id"], read) == holder(fid, read)]
        for fid in _subjects(said, sentence, span, known)
    ]
    return [claim for claims in held for claim in claims] if held and all(held) else None


def _states_said(said: _Said, sentence: range, span: _Span) -> set[str]:
    words = {match.group(1).lower() for match in _STATE.finditer(said.text, *_ends(sentence))}
    if not words:
        return {"accepted"}
    beside = _STATE_AFTER.match(said.text, span.end, sentence.stop) or _STATE_BEFORE.search(
        said.text[sentence.start : span.start]
    )
    return {_STATES[word] for word in words} if beside else set()


def _ends(sentence: range) -> tuple[int, int]:
    return sentence.start, sentence.stop


def _facts_said(said: _Said, sentence: range, span: _Span, known: _Known) -> set[str]:
    before = said.text[: span.start]
    if _BOTH_BEFORE.search(before) or _BOTH_AFTER.match(said.text, span.end):
        return {"owner", "operator"}
    beside = _DOES.match(said.text, span.end) or _DONE_BY.search(before)
    if beside:
        return {"owner" if beside.group(1) else "operator"}
    called = _IS_ITS.match(said.text, span.end, sentence.stop)
    if called:
        return {called.group(1).lower()}
    start = 0 if said.item else sentence.start
    facts = [
        (match.start(), known.fact_words[word])
        for match in known.fact_pattern.finditer(said.text, start, sentence.stop)
        if (word := match.group().lower()) in known.fact_words
    ]
    facts += [
        (match.start(), _FACT_OF[verb])
        for verb, pattern in _VERBS.items()
        for match in pattern.finditer(said.text, start, sentence.stop)
    ]
    ahead = [fact for at, fact in sorted(facts) if at < span.start]
    edge = _CLAUSE_EDGE.search(said.text, span.end, sentence.stop)
    clause = edge.start() if edge else sentence.stop
    behind = [fact for at, fact in sorted(facts) if span.end <= at < clause]
    return set(ahead[-1:] or behind[:1])


def _subjects(said: _Said, sentence: range, span: _Span, known: _Known) -> list[str]:
    things = [other for other in said.spans if other.kind == "thing"]
    here = [thing for thing in things if thing.start in sentence]
    before = [thing for thing in here if thing.end <= span.start]
    tied = _tied(said, span, [thing for thing in here if thing.start >= span.end])
    if tied:
        return tied
    if before and _opens(said, sentence, before[-1], span, known):
        return [before[-1].name]
    headed = things and things[0].start == 0 and said.text.startswith(":", things[0].end)
    if headed and _plain(said.text[things[0].end : span.start], known):
        return [things[0].name]
    named = here or said.lead or [t for t in things if t.start < sentence.start]
    words = said.earlier + " " + _around_the_spans(said, range(sentence.stop))
    of_a_line = _THE_PIPELINE.search(words) and not all(
        known.read.features[fid].get("kind") == "line" for fid in known.asked
    )
    if (
        named
        or of_a_line
        or _ANOTHER.search(words)
        or not _plain_clause(said, sentence, span, known)
    ):
        return []
    return known.asked


def _plain(words: str, known: _Known) -> bool:
    said = (
        re.sub(r"['’]s\b", "", words.lower())
        .replace("first shown", "shown")
        .replace("first to show", "shown")
    )
    return all(word in _PLAIN or word in known.fact_words for word in _WORD.findall(said))


def _plain_clause(said: _Said, sentence: range, span: _Span, known: _Known) -> bool:
    before = _CLAUSE_EDGE.split(said.text[sentence.start : span.start])[-1]
    after = _CLAUSE_EDGE.split(said.text[span.end : sentence.stop])[0]
    return _plain(before, known) and _plain(after, known)


def _around_the_spans(said: _Said, sentence: range) -> str:
    letters = list(said.text)
    for span in said.spans:
        if span.kind in ("thing", "value", "map"):
            letters[span.start : span.end] = " " * (span.end - span.start)
    return "".join(letters)[sentence.start : sentence.stop]


def _opens(said: _Said, sentence: range, thing: _Span, span: _Span, known: _Known) -> bool:
    between = said.text[thing.end : span.start]
    opens = _OPENS_A_CLAUSE.search(said.text[sentence.start : thing.start])
    fact = opens and opens.group(1)
    return (
        opens is not None
        and (not fact or fact.lower() in known.fact_words)
        and not re.search(r"[,;:\d]", between)
        and _plain(between, known)
    )


def _tied(said: _Said, span: _Span, after: list[_Span]) -> list[str]:
    if not after:
        return []
    between = list(said.text[span.end : after[0].start])
    for other in said.spans:
        if other.kind == "value" and span.end <= other.start < after[0].start:
            between[other.start - span.end : other.end - span.end] = " " * (other.end - other.start)
    words = "".join(between)
    does = _DOES.match(words)
    if not _FOR.fullmatch(words) and not (does and not words[does.end() :].strip()):
        return []
    named = [after[0]]
    for one, other in pairwise(after):
        if said.text[one.end : other.start] not in (" and ", ", ", ", and "):
            break
        named.append(other)
    following = [s.start for s in said.spans if s.start >= named[-1].end and s.kind == "value"]
    ends = said.text[named[-1].end : min(following, default=len(said.text))]
    ended = _LIST_ENDS.match(ends) or (following and ends.strip() in ("and", "or"))
    return [thing.name for thing in named] if len(named) == 1 or ended else []


def _held_by(feature_id: str, claims: list[Json], known: _Known) -> list[Json]:
    whose = holder(feature_id, known.read)
    own = [c for c in claims if holder(c["feature_id"], known.read) == whose]
    return own or [c for c in claims if c["feature_id"] in known.holders(feature_id)]


def _of_the_date_said(said: _Said, sentence: range, span: _Span, claims: list[Json]) -> list[Json]:
    beside = _AND_ITS_DATE.match(said.text, span.end)
    opening = _OPENING_DATE.match(said.text, sentence.start)
    years = {year for date in (beside, opening) if date for year in _YEAR.findall(date.group())}
    words = QUOTED.sub(" ", said.text[sentence.start : sentence.stop])
    years = years or set(_YEAR.findall(_MAP_YEAR.sub(" ", words)))
    dated = {claim["id"]: set(_YEAR.findall(_period(claim))) for claim in claims}
    return [c for c in claims if not years or not dated[c["id"]] or years & dated[c["id"]]]


def _period(claim: Json) -> str:
    try:
        return period_words(claim)
    except Unfillable:
        return ""


def _pieces(said: _Said, numbers: dict[int, list[int]], refs: _Refs) -> list[Piece]:
    edges = {n for span in said.spans for n in (span.start, span.end)}
    cuts = sorted({0, len(said.text), *edges, *numbers})
    at = {span.start: span for span in said.spans}
    pieces: list[Piece] = []
    for start, end in pairwise(cuts):
        span = at.get(start)
        kind = "value" if span and span.kind == "map" else span.kind if span else "words"
        piece = {
            "text": said.text[start:end],
            "kind": kind,
            "ref": refs.at("feature", span.name) if span and kind == "thing" else None,
            "sources": numbers.get(end, []),
        }
        pieces.append(Piece.model_validate(piece))
    return pieces
