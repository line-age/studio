import re
from collections.abc import Callable, Iterable
from itertools import pairwise
from typing import Literal, NamedTuple

from src.answer.binding import holders
from src.answer.marking import QUOTED, things_named
from src.answer.render import (
    BY_HAND,
    Read,
    Unfillable,
    holder,
    period_words,
    ref_to,
    source_of,
    value_words,
)
from src.answer.schemas import Answer, Line, Piece, Ref, Statement
from src.clients import value_rules
from src.json_types import Json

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
_VERB = {"own": "owner", "operat": "operator", "run": "operator", "ran": "operator"}
_VERBS = re.compile(r"\b(own|operat|run|ran)\w*\b", re.IGNORECASE)
_BOTH = re.compile(r"\b(?:both|same|all|each|every)\b", re.IGNORECASE)
_PROPOSED = re.compile(r"\bpropos", re.IGNORECASE)
_FOR = re.compile(r"[\s,]*(?:and[\s,]*)*(?:\(?(?:in |by |since )?\d{4}\)?,?)?\s*for (?:both )?")
_STATE_WORDS = re.compile(r"\b(?:(?P<unknown>unknown)|(?P<proposed>proposed))\b", re.IGNORECASE)


class _Span(NamedTuple):
    start: int
    end: int
    kind: str
    name: str = ""


class _Said(NamedTuple):
    text: str
    spans: list[_Span]
    lead: list[str]
    read: Read


def add_lines(answer: Answer, read: Read) -> int:
    return sum(
        _add(statement, read)
        for statement in answer.statements
        if statement.kind in SENTENCES and statement.text.strip()
    )


def _add(statement: Statement, read: Read) -> int:
    own_words = statement.kind == "answer"
    refs = _Refs(statement.refs, read)
    unclear = 0
    lead: list[str] = []
    for written in statement.text.split("\n"):
        if not written.strip():
            continue
        item = written.startswith(_ITEM)
        text = written.removeprefix(_ITEM)
        said = _Said(text, _spans(text, read, refs, own_words=own_words), lead, read)
        if not item:
            lead = [span.name for span in said.spans if span.kind == "thing"]
        numbers: dict[int, list[int]] = {}
        if own_words:
            numbers, missed = _numbers(said, refs)
            unclear += missed
        statement.lines.append(Line(item=item, pieces=_pieces(said, numbers, refs)))
    if not own_words:
        exact = [ref.id for ref in statement.refs if ref.type == "claim"]
        statement.lines[-1].pieces[-1].sources = refs.sources(exact)
    return unclear


class _Refs:
    def __init__(self, refs: list[Ref], read: Read) -> None:
        self.refs, self.read = refs, read

    def at(self, kind: Literal["claim", "feature"], thing: str) -> int:
        for n, ref in enumerate(self.refs):
            if ref.type == kind and ref.id == thing:
                return n
        self.refs.append(ref_to(kind, thing, self.read))
        return len(self.refs) - 1

    def named(self, sources: list[int]) -> frozenset[str | None]:
        return frozenset(self.refs[n].source for n in sources)

    def sources(self, claim_ids: Iterable[str]) -> list[int]:
        by_source: dict[str, str] = {}
        for claim_id in claim_ids:
            source = _source(self.read.claims.get(claim_id))
            if source:
                by_source.setdefault(source, claim_id)
        return [self.at("claim", claim_id) for claim_id in by_source.values()]


def _source(claim: Json | None) -> str | None:
    source = source_of(claim) if claim else None
    return None if source is None or source.startswith(BY_HAND) else source


def _value(claim: Json) -> str | None:
    try:
        return value_words(claim).rstrip(".")
    except Unfillable:
        return None


def _claims_by_value(read: Read) -> dict[str, list[Json]]:
    out: dict[str, list[Json]] = {}
    for claim in read.claims.values():
        value = _value(claim) if claim["attribute_key"] != "route" else None
        if value:
            out.setdefault(value, []).append(claim)
    return out


def _any_of(words: Iterable[str]) -> str:
    return "|".join(re.escape(word) for word in sorted(words, key=len, reverse=True))


def _spans(text: str, read: Read, refs: _Refs, *, own_words: bool) -> list[_Span]:
    quoted = [range(m.start(), m.end()) for m in QUOTED.finditer(text)]
    found: list[_Span] = []

    def take(span: _Span) -> None:
        if not any(span.start in quote for quote in quoted) and all(
            span.end <= other.start or span.start >= other.end for other in found
        ):
            found.append(span)

    values = _claims_by_value(read)
    names = {
        name.lower(): ids[0]
        for name, ids in things_named(read).items()
        if len(ids) == 1 and read.features[ids[0]].get("kind") in ("section", "line")
    }
    if names:
        for match in re.finditer(rf"(?<![\w-])(?:{_any_of(names)})(?![\w-])", text, re.IGNORECASE):
            if own_words and match.group() in values and _NAMING.search(text[: match.start()]):
                continue
            take(_Span(match.start(), match.end(), "thing", names[match.group().lower()]))
    if own_words:
        for pattern in _FIRST_MAP:
            for match in pattern.finditer(text):
                take(_Span(match.start("map"), match.end("map"), "map", match.group("year")))
    else:
        exact = {ref.id for ref in refs.refs if ref.type == "claim"}
        values = {v: held for v, held in values.items() if any(c["id"] in exact for c in held)}
    if values:
        for match in re.finditer(rf"(?<![\w.])(?:{_any_of(values)})(?!\w)", text):
            stop = text.startswith(".", match.end()) and any(
                value_words(claim).endswith(".") for claim in values[match.group()]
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


def _numbers(said: _Said, refs: _Refs) -> tuple[dict[int, list[int]], int]:
    unclear = 0
    numbers: dict[int, list[int]] = {}
    for sentence in _sentences(said):
        values: list[tuple[int, list[int]]] = []
        for span in said.spans:
            if span.start not in sentence or span.kind not in ("map", "value"):
                continue
            backing = _backing(said, sentence, span)
            if backing is None:
                unclear += 1
            elif sources := refs.sources(claim["id"] for claim in backing):
                if span.kind == "map":
                    numbers[span.end] = sources
                else:
                    values.append((span.end, sources))
        values += [(end, refs.sources(ids)) for end, ids in _quotes(said, sentence)]
        if len({refs.named(sources) for _, sources in values}) == 1:
            together = dict.fromkeys(n for _, sources in values for n in sources)
            values = [(sentence.stop, list(together))]
        numbers |= dict(values)
    return numbers, unclear


def _quotes(said: _Said, sentence: range) -> list[tuple[int, list[str]]]:
    out: list[tuple[int, list[str]]] = []
    for quote in QUOTED.finditer(said.text):
        words = quote.group()[1:-1].rstrip(".")
        claims = [
            claim
            for claim in said.read.claims.values()
            if words and any(words in str(c.get("quote") or "") for c in claim["citations"])
        ]
        if quote.start() in sentence and len({_source(c) for c in claims} - {None}) == 1:
            out.append((quote.end(), [claim["id"] for claim in claims]))
    return out


def _first_map_claims(year: str, read: Read) -> list[Json]:
    return [
        read.claims[claim_id]
        for item in read.worked.values()
        if item["what"] == "first_edition" and item["values"].get("year") == year
        for claim_id in item["rests_on"]
        if claim_id in read.claims
    ]


def _backing(said: _Said, sentence: range, span: _Span) -> list[Json] | None:
    read = said.read
    if span.kind == "map":
        claims = _first_map_claims(span.name, read)
    else:
        claims = _of_the_fact_said(said, span, _claims_by_value(read)[span.name])
    held: list[Json] = []
    for subjects in _subjects(said, sentence, span):
        held = [
            claim
            for fid in subjects
            for claim in _held_by(fid, claims, read, joined=span.kind == "value")
        ]
        if held or (subjects and span.kind == "map"):
            break
    if span.kind == "map" and not held:
        return None
    claims = list({claim["id"]: claim for claim in held}.values()) or claims
    claims = _of_the_year_said(said, sentence, span, claims)
    proposed = _PROPOSED.search(said.text, sentence.start, sentence.stop) is not None
    claims = _keep(claims, lambda c: (c["status"] == "candidate") == proposed)
    facts = {claim["attribute_key"] for claim in claims}
    whose = {holder(claim["feature_id"], read) for claim in claims}
    several = len(facts) > 1 or (len(whose) > 1 and not held)
    return None if several and len({_source(claim) for claim in claims}) > 1 else claims


def _keep(claims: list[Json], wanted: Callable[[Json], bool]) -> list[Json]:
    return [claim for claim in claims if wanted(claim)] or claims


def _of_the_fact_said(said: _Said, span: _Span, claims: list[Json]) -> list[Json]:
    words = value_rules.fact_words(said.read.network)
    pattern = re.compile(rf"\b(?:{value_rules.words_pattern(words)})\b", re.IGNORECASE)
    facts = [(m.start(), words[m.group().lower()]) for m in pattern.finditer(said.text)]
    facts += [(m.start(), _VERB[m.group(1).lower()]) for m in _VERBS.finditer(said.text)]
    before = [fact for at, fact in sorted(facts) if at < span.start]
    after = [fact for at, fact in sorted(facts) if at >= span.end]
    for fact in (*reversed(before), *after):
        if kept := [claim for claim in claims if claim["attribute_key"] == fact]:
            return kept
    return claims


def _subjects(said: _Said, sentence: range, span: _Span) -> Iterable[list[str]]:
    things = [other for other in said.spans if other.kind == "thing"]
    yield _said_for(said, span, [t for t in things if t.start in sentence and t.start > span.start])
    before = [t.name for t in things if t.start in sentence and t.start < span.start]
    if before:
        both = _BOTH.search(said.text, sentence.start, sentence.stop)
        yield before if both else before[-1:]
    yield [t.name for t in things if t.start < sentence.start][-1:]
    yield said.lead
    yield [fid for fid in said.read.asked_about or [] if fid in said.read.features]


def _said_for(said: _Said, span: _Span, after: list[_Span]) -> list[str]:
    if not after:
        return []
    between = list(said.text[span.end : after[0].start])
    for other in said.spans:
        if other.kind == "value" and span.end <= other.start < after[0].start:
            between[other.start - span.end : other.end - span.end] = " " * (other.end - other.start)
    if not _FOR.fullmatch("".join(between)):
        return []
    named = [after[0].name]
    for one, other in pairwise(after):
        if said.text[one.end : other.start] not in (" and ", ", ", ", and "):
            break
        named.append(other.name)
    return named


def _held_by(feature_id: str, claims: list[Json], read: Read, *, joined: bool) -> list[Json]:
    own = [c for c in claims if holder(c["feature_id"], read) == holder(feature_id, read)]
    if own or not joined:
        return own
    return [c for c in claims if c["feature_id"] in holders(feature_id, read)]


def _of_the_year_said(said: _Said, sentence: range, span: _Span, claims: list[Json]) -> list[Json]:
    following = [s.start for s in said.spans if s.start >= span.end and s.kind == "value"]
    ends = min([sentence.stop, *following])
    years = set(_YEAR.findall(said.text[span.end : ends]))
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
