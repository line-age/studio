import logging
import re
from collections.abc import Callable, Iterable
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
_PLACE_AFTER_IN = r"(?!\s+(?:[A-Z\d]|(?:the|this|these|that|those|all|a|an|its|their)\b))"
_VERBS = {
    "own": re.compile(r"\b(?:owns|owned)\b", re.IGNORECASE),
    "operate": re.compile(r"\b(?:operates|operated|runs|ran|run)\b", re.IGNORECASE),
}
_FACT_OF = {"own": "owner", "operate": "operator"}
_DOES = re.compile(
    r"\s+(?:also\s+|both\s+)?(?:(owns|owned)|(operates|operated|runs|ran))\b", re.IGNORECASE
)
_DONE_BY = re.compile(r"(?:(owned)|(operated|run)) by (?:the )?$", re.IGNORECASE)
_IS_ITS = re.compile(r"\s+(?:is|was)\b[^.;,]{0,40}?\b(owner|operator)\b", re.IGNORECASE)
_PROPOSED = re.compile(r"\bpropos", re.IGNORECASE)
_REJECTED = re.compile(r"\breject", re.IGNORECASE)
_LOOSE = re.compile(r"[,;:]|\b(?:and|but|while|whereas|or|it|its|this)\b", re.IGNORECASE)
_OPENS_A_CLAUSE = re.compile(
    r"(?:^(?:(?:yes|no), )?|[,;] (?:(?:and|but|while|whereas) )?)(?:the )?(?:\w+ of (?:the )?)?$",
    re.IGNORECASE,
)
_LISTED = re.compile(r"(?:, (?:and )?| and )$")
_THE_PIPELINE = re.compile(r"\b(?:pipe)?lines?\b", re.IGNORECASE)
_DATE = (
    r"(?:,? \(?(?:as of |in |by |from |since |for |dated )?"
    r"(?:(?:January|February|March|April|May|June|July|August|September|October|November"
    r"|December) )?(?:1[789]|20)\d{2}(?:-\d{2})?(?: to \d{4})?\)?(?!\w| (?:\w+ )?map\b))"
)
_AND_ITS_DATE = re.compile(rf"{_DATE}?")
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


class _Subjects(NamedTuple):
    ids: list[str]
    sure: bool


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
            rf"(?<![\w.])(?:(?:{_any(inches)}){_PLACE_AFTER_IN}|(?:{_any(others)}))(?!\w)"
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
    unclear = 0
    for written in statement.text.split("\n"):
        if not written.strip():
            continue
        item = written.startswith(_ITEM)
        text = written.removeprefix(_ITEM)
        said = _Said(text, item, _spans(text, known, None if own_words else exact), lead)
        if not item:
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
    claims = _of_the_state_said(said, sentence, known.values[span.name])
    claims = _of_the_fact_said(said, sentence, span, claims, known)
    subjects = _subjects(said, sentence, span, known)
    if subjects.ids:
        whole = _THE_PIPELINE.search(said.text, sentence.start, sentence.stop) is not None
        held = [c for fid in subjects.ids for c in _held_by(fid, claims, known, whole=whole)]
        claims = list({claim["id"]: claim for claim in held}.values())
        if not claims:
            return None
    claims = _of_the_year_said(said, sentence, span, claims)
    of = {(holder(claim["feature_id"], known.read), claim["attribute_key"]) for claim in claims}
    facts = {fact for _, fact in of}
    clear = len(of) == 1 or (subjects.sure and len(facts) == 1)
    return claims if clear or len({_source(claim) for claim in claims}) == 1 else None


def _first_map(said: _Said, sentence: range, span: _Span, known: _Known) -> list[Json] | None:
    read = known.read
    shown = [
        read.claims[claim_id]
        for item in read.worked.values()
        if item["what"] == "first_edition" and item["values"].get("year") == span.name
        for claim_id in item["rests_on"]
        if claim_id in read.claims
    ]
    subjects = _subjects(said, sentence, span, known)
    held = [
        [c for c in shown if holder(c["feature_id"], read) == holder(fid, read)]
        for fid in subjects.ids
    ]
    return [claim for claims in held for claim in claims] if held and all(held) else None


def _keep(claims: list[Json], wanted: Callable[[Json], bool]) -> list[Json]:
    return [claim for claim in claims if wanted(claim)] or claims


def _of_the_state_said(said: _Said, sentence: range, claims: list[Json]) -> list[Json]:
    rejected = _REJECTED.search(said.text, sentence.start, sentence.stop) is not None
    proposed = _PROPOSED.search(said.text, sentence.start, sentence.stop) is not None
    if rejected and proposed:
        return _keep(claims, lambda claim: claim["status"] != "accepted")
    if rejected:
        return _keep(claims, lambda claim: claim["status"] == "rejected")
    claims = [claim for claim in claims if claim["status"] != "rejected"]
    return _keep(claims, lambda claim: (claim["status"] == "candidate") == proposed)


def _of_the_fact_said(
    said: _Said, sentence: range, span: _Span, claims: list[Json], known: _Known
) -> list[Json]:
    beside = _DOES.match(said.text, span.end) or _DONE_BY.search(said.text[: span.start])
    if beside:
        fact = "owner" if beside.group(1) else "operator"
        return [claim for claim in claims if claim["attribute_key"] == fact]
    called = _IS_ITS.match(said.text, span.end, sentence.stop)
    if called:
        return [claim for claim in claims if claim["attribute_key"] == called.group(1).lower()]
    label = range(sentence.stop) if said.item else sentence
    facts = [
        (match.start(), known.fact_words.get(match.group().lower(), ""))
        for match in known.fact_pattern.finditer(said.text, label.start, label.stop)
    ]
    facts += [
        (match.start(), _FACT_OF[verb])
        for verb, pattern in _VERBS.items()
        for match in pattern.finditer(said.text, label.start, label.stop)
    ]
    before = [fact for at, fact in sorted(facts) if at < span.start]
    after = [fact for at, fact in sorted(facts) if at >= span.end]
    for fact in (*reversed(before), *after):
        if kept := [claim for claim in claims if claim["attribute_key"] == fact]:
            return kept
    return claims


def _subjects(said: _Said, sentence: range, span: _Span, known: _Known) -> _Subjects:
    things = [other for other in said.spans if other.kind == "thing"]
    here = [thing for thing in things if thing.start in sentence]
    tied = _tied(said, span, [thing for thing in here if thing.start >= span.end])
    if things and things[0].start == 0 and said.text.startswith(":", things[0].end):
        tied = tied or [things[0].name]
    before = [thing for thing in here if thing.end <= span.start]
    if not tied and before and _opens(said, sentence, before, span):
        tied = [before[-1].name]
    if tied:
        return _Subjects(tied, sure=True)
    named = [thing.name for thing in things if thing.start < sentence.stop] + said.lead
    return _Subjects(
        list(dict.fromkeys([*named, *known.asked])), sure=not named and bool(known.asked)
    )


def _opens(said: _Said, sentence: range, before: list[_Span], span: _Span) -> bool:
    last = before[-1]
    lead_in = said.text[sentence.start : last.start]
    listed = len(before) > 1 and _LISTED.fullmatch(said.text[before[-2].end : last.start])
    return (
        _OPENS_A_CLAUSE.search(lead_in) is not None
        and not listed
        and not _LOOSE.search(said.text, last.end, span.start)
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
    named = [after[0].name]
    for one, other in pairwise(after):
        if said.text[one.end : other.start] not in (" and ", ", ", ", and "):
            break
        named.append(other.name)
    return named


def _held_by(feature_id: str, claims: list[Json], known: _Known, *, whole: bool) -> list[Json]:
    whose = holder(feature_id, known.read)
    own = [c for c in claims if holder(c["feature_id"], known.read) == whose]
    if own and not whole:
        return own
    return [c for c in claims if c in own or c["feature_id"] in known.holders(feature_id)]


def _of_the_year_said(said: _Said, sentence: range, span: _Span, claims: list[Json]) -> list[Json]:
    values = [s for s in said.spans if s.kind == "value" and s.start in sentence]
    next_one = min([sentence.stop, *(s.start for s in values if s.start >= span.end)])
    last_one = max([sentence.start, *(s.end for s in values if s.end <= span.start)])
    years = set(_YEAR.findall(said.text[span.end : next_one]))
    years = years or set(_YEAR.findall(said.text[last_one : span.start]))
    return _keep(claims, lambda claim: bool(years & set(_YEAR.findall(_period(claim)))))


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
