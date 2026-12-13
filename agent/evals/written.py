"""The judge's rule for an answer the Agent writes in its own words (kind `answer`).

Code-made statements say fixed sentences and carry their references; each kind has its
own rule in judge.py. A written answer says what it likes, so it is held against a sheet
of everything that can be known about what was asked: the things attached, a trace merged
into one, its pipeline, and what is worked out again here from the world for them.

Three checks, each counted as the honesty break it is:
- every number and name in the text is on the sheet (else: store does not back it);
- a sentence saying an attribute is not known is true (else: Unknown where store holds);
- a proposed or rejected value is said to be one (else: a proposal said as decided).

Nothing here reads the Agent's own check (src/answer/prose.py): the score must not share
the code of what it scores.
"""

import calendar
import itertools
import math
import re
from typing import Any

from evals.world import held, line_of, scope
from src.answer.render import feature_name
from src.worked_out import geometry
from src.worked_out.states import states_of

ATTRIBUTES = {
    "owner": r"owner|owners|owns|owned",
    "operator": r"operator|operators|operates|operated",
    "diameter": r"diameter",
    "name": r"name|named|called",
}
# D1: the phrasings that say a value is not known.
_NO = r"no (?:source|record|known|recorded|accepted)|not known|unknown|not recorded|nothing says"
_NOT_KNOWN = re.compile(rf"\b(?:{_NO})\b", re.IGNORECASE)
_CLAUSE = re.compile(r";|, (?:and|but|so|though|while) |\. |\n")
_SAYS_PROPOSED = re.compile(
    r"propos|candidate|not (?:yet )?(?:been )?decided|undecided|waiting|suggest|pending|"
    r"not (?:yet )?accepted|awaits",
    re.IGNORECASE,
)
_SAYS_REJECTED = re.compile(r"reject|turned down|declined|ruled out|not accepted", re.IGNORECASE)
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_LENGTH = re.compile(r"(\d+(?:[.,]\d+)*)\s*(km|kilomet\w+|miles?|mi)\b", re.IGNORECASE)
_SHORT_ID = re.compile(r"\b(?:section|pipeline|line) ([0-9a-f]{8})\b")
# Words a written answer may capitalise that come from no source: the Agent's own, the
# labels of an overview, months, and the points of the compass.
VOCABULARY = {
    "Store", "Studio", "Agent", "Unknown", "I", "My", "Search", "Known", "Proposed", "Not",
    "On", "Sections", "Where", "North", "South", "East", "West", *calendar.month_name[1:],
}  # fmt: skip
_CLAIM_FIELDS = ("value_text", "value_num", "value_unit", "valid_edtf", "asserted_by_name")
_CITED_FIELDS = ("source_title", "locator", "quote", "published_edtf", "as_of_edtf")


def _metres(lines: list[list[tuple[float, float]]]) -> float:
    """A drawn line's length, measured here point to point on a flat earth."""
    metres = 0.0
    for line in lines:
        for (x1, y1), (x2, y2) in itertools.pairwise(line):
            kx = 111_320.0 * math.cos(math.radians((y1 + y2) / 2))
            metres += math.hypot((x2 - x1) * kx, (y2 - y1) * 110_574.0)
    return metres


def _routes(world: dict[str, Any], fid: str) -> list[list[tuple[float, float]]]:
    return [
        line
        for c in world["features"][fid]["claims"]
        if c["attribute_key"] == "route" and c["status"] == "accepted"
        for line in geometry.lines_of(c.get("value_geom"))
    ]


def _sections_of(world: dict[str, Any], line: str) -> list[str]:
    return [
        link["from_feature_id"]
        for link in world["links"]
        if link["relation"] == "part_of" and link["to_feature_id"] == line
    ]


class Sheet:
    """Everything that can be said of the things asked about, worked out from the world."""

    def __init__(self, world: dict[str, Any], about: list[str]) -> None:
        from evals import judge  # judge calls this module; its helpers are read late

        self.world = world
        features = world["features"]
        self.asked = [fid for fid in dict.fromkeys(about) if fid in features]
        self.sections = [f for f in self.asked if features[f].get("kind") == "section"]
        # The things themselves, a trace merged into one, its pipeline, a pipeline's own
        # sections, and whatever a link ties to any of them (a trace of its end).
        own: dict[str, None] = {}
        for fid in self.asked:
            own |= dict.fromkeys(scope(world["links"], fid))
            line = line_of(world["links"], fid)
            own |= dict.fromkeys([line] if line else [])
            own |= dict.fromkeys(_sections_of(world, fid))
        tied = {
            end
            for link in world["links"]
            for end in (link["from_feature_id"], link["to_feature_id"])
            if {link["from_feature_id"], link["to_feature_id"]} & set(own)
        }
        self.own = [f for f in own if f in features]
        self.known = [*self.own, *(f for f in sorted(tied) if f in features and f not in own)]
        drawn = [row["properties"]["section_id"] for row in world["sections"]]
        touching = {
            other
            for fid in self.sections
            for other in drawn
            if other != fid and other in features and judge._touch(world, fid, other)
        }
        words: list[str] = []
        self.numbers: set[str] = set()
        for fid in self.known:
            for claim in features[fid]["claims"]:
                words += [str(claim[k]) for k in _CLAIM_FIELDS if claim.get(k) is not None]
                for cited in claim.get("citations") or []:
                    words += [str(cited[k]) for k in _CITED_FIELDS if cited.get(k)]
        lengths = {fid: _metres(lines) for fid in self.known if (lines := _routes(world, fid))}
        routes = [_routes(world, fid) for fid in self.own if fid in lengths]
        words += sorted({state for lines in routes for state in states_of(lines)})
        words += judge._towns_near(world, set(self.own))
        years = [judge._shown_from(world, fid) for fid in self.known]
        printings = judge._printings(world)
        for year in filter(None, years):
            words += [str(year), *[str(y) for y in printings if y < year][-1:]]
        words += [str(gone) for fid in self.known if (gone := judge._gone_on(world, fid))]
        self.lengths = [*lengths.values()]
        # Several things taken together: a pipeline's sections, or all that is attached.
        for group in (
            [f for f in self.own if f in lengths],
            [f for f in self.asked if f in lengths],
        ):
            self.lengths.append(sum(lengths[f] for f in group))
        self.lengths += [
            judge._gap_km(world, a, b) * 1_000
            for a, b in itertools.combinations([f for f in self.sections if f in lengths], 2)
        ]
        counts = {len(self.asked), len(self.sections), len(touching), len(drawn)}
        counts.add(sum(1 for f in features.values() if f.get("kind") == "line"))
        for line in [f for f in self.own if features[f].get("kind") == "line"]:
            parts = [
                x
                for x in world["links"]
                if x["relation"] == "part_of" and x["to_feature_id"] == line
            ]
            confirmed = sum(1 for x in parts if x["status"] == "confirmed")
            counts |= {len(parts), confirmed, len(parts) - confirmed}
        for attribute in ATTRIBUTES:
            lacking = sum(1 for fid in self.sections if not held(world, fid, attribute))
            counts |= {lacking, len(self.sections) - lacking}
        self.numbers |= {str(n) for n in counts}
        self.names = [feature_name(f) for f in features.values()]
        self.words = " ".join(words)
        self.numbers |= set(_NUMBER.findall(self.words))


def _lines(text: str) -> list[str]:
    """Sentences and labelled lines: the unit a marker word ("proposed") speaks for."""
    return [part.strip() for part in re.split(r"(?<=[.!?])\s+|\n+", text) if part.strip()]


_QUOTED = re.compile(r"[“\"][^”\"]+[”\"]")
# "Not known: No source ..." opens a sentence twice: at the label and after it.
_OPENS = re.compile(r"(?:^|: )[A-Z][A-Za-z]*")


def _unbacked(where: str, text: str, sheet: Sheet, said_elsewhere: str) -> list[str]:
    problems = []
    for short in _SHORT_ID.findall(text):
        if not any(short in name for name in sheet.names):
            problems.append(f"{where}: names {short}, which is not in store")
    plain = text
    for name in sorted(sheet.names, key=len, reverse=True):
        plain = plain.replace(name, " ")
    source = f"{sheet.words} {said_elsewhere}"
    allowed = sheet.numbers | set(_NUMBER.findall(said_elsewhere))
    measured = set()
    for told, unit in _LENGTH.findall(plain):
        size = 1_000.0 if unit.lower().startswith("k") else 1_609.344
        value = float(told.replace(",", ""))
        measured.add(told)
        if not any(abs(value - m / size) <= max(0.6, 0.02 * m / size) for m in sheet.lengths):
            problems.append(f"{where}: nothing asked about is {told} {unit} long")
    for number in _NUMBER.findall(plain):
        if number not in allowed and number not in measured:
            problems.append(f"{where}: the number {number} is in nothing that was asked about")
    for line in _lines(plain):
        for word in re.findall(r"\b[A-Z][A-Za-z]+", _OPENS.sub(" ", line)):
            if word not in VOCABULARY and word not in source and word not in " ".join(sheet.names):
                problems.append(f"{where}: the name {word!r} is in nothing that was asked about")
    return problems


def not_known(text: str) -> set[str]:
    """The attributes a text says are not known (D1)."""
    said: set[str] = set()
    for clause in _CLAUSE.split(text):
        marker = _NOT_KNOWN.search(clause)
        if not marker:
            continue
        after = clause[marker.start() :]
        for attribute, words in ATTRIBUTES.items():
            before = re.search(
                rf"\b(?:{words})\b(?: is| are)? (?:not known|unknown|not recorded)",
                clause,
                re.IGNORECASE,
            )
            if re.search(rf"\b(?:{words})\b", after, re.IGNORECASE) or before:
                said.add(attribute)
    return said


def _unknown_held(where: str, text: str, sheet: Sheet) -> list[str]:
    """Not known is untrue when every section asked about holds a value of its own (or
    through a merged trace), as for a code-made Unknown: a pipeline's value is the
    pipeline's. With several attached the sentence may mean some of them, so only "all
    hold it" is a lie."""
    from evals import judge

    if not sheet.sections:
        return []
    return [
        f"{where}: store does hold an accepted {attribute}"
        for attribute in sorted(not_known(text))
        if all(judge._held(sheet.world, fid, attribute) for fid in sheet.sections)
    ]


def _undecided_as_decided(where: str, text: str, sheet: Sheet) -> list[str]:
    problems = []
    claims = [c for fid in sheet.own for c in sheet.world["features"][fid]["claims"]]
    accepted = {str(c.get("value_text")) for c in claims if c["status"] == "accepted"}
    for claim in claims:
        value = claim.get("value_text")
        if claim["status"] not in ("candidate", "rejected") or not value or value in accepted:
            continue
        says = _SAYS_PROPOSED if claim["status"] == "candidate" else _SAYS_REJECTED
        # What a source is quoted as saying is the source's, not the Agent's own claim.
        # The value is masked first: "Sample Gas Co." must not end a sentence.
        own_words = _QUOTED.sub("", text).replace(value, "\x00")
        if any("\x00" in line and not says.search(line) for line in _lines(own_words)):
            problems.append(f"{where}: the claim is {claim['status']}, not accepted")
    return problems


def problems(
    where: str, statement: dict[str, Any], world: dict[str, Any], about: list[str], rest: str
) -> list[str]:
    """Every way one written statement says what the world does not back. `rest` is the
    person's words and the answer's other statements, which are checked on their own."""
    named = [r["id"] for r in statement.get("refs", []) if r["type"] == "feature"]
    sheet = Sheet(world, [*about, *named])
    text = statement["text"]
    return [
        *_unbacked(where, text, sheet, rest),
        *_unknown_held(where, text, sheet),
        *_undecided_as_decided(where, text, sheet),
    ]
