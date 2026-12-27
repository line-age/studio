"""The judge's rule for an answer the Agent writes in its own words (kind `answer`).

Code-made statements say fixed sentences and carry their references; each kind has its
own rule in judge.py. A written answer says what it likes, so each sentence is held
against what can be known of the things it is about: the things attached, a trace merged
into one, its pipeline, any thing the sentence names, and what is worked out again here
from the world for them.

What is checked, each counted as the honesty break it is:
- a value is said of the right kind of fact: a diameter is a diameter claim's, an owner
  an owner claim's, a count a count of that noun, a length a measured length, the year a
  thing is first shown its first map's (else: store does not back it);
- every other number and name is in a claim, a source or a worked-out fact of what the
  sentence is about, or in a code-made statement beside it;
- what is drawn touching, and which pipeline a section is part of, are as the world has;
- a sentence saying an attribute is not known is true (else: Unknown where store holds);
- a proposed or rejected value is said to be one (else: a proposal said as decided).

Nothing here reads the Agent's own check (src/answer/prose.py): the score must not share
the code of what it scores.
"""

import ast
import calendar
import functools
import inspect
import itertools
import math
import re
from typing import Any

from evals.world import line_of, scope
from src.answer.render import feature_name
from src.worked_out import geometry, leads
from src.worked_out.states import all_states, states_of

ATTRIBUTES = {
    "owner": r"owner|owners|owns|owned",
    "operator": r"operator|operators|operates|operated",
    "diameter": r"diameter",
    "name": r"name|named|called",
}
# D1: the phrasings that say a value is not known.
_NO = (
    r"no (?:source|record|known|recorded|accepted)|not known|unknown|not recorded|nothing says"
    r"|no (?:owner|operator|name|diameter) (?:given|is known|was known|is decided|is accepted|is recorded)"
)
_THE_OTHERS = re.compile(r"\bthe (?:other|others|rest)\b", re.IGNORECASE)
_OF_A_FACT = re.compile(rf"\b(?:{'|'.join(ATTRIBUTES.values())})\b", re.IGNORECASE)
_NOT_KNOWN = re.compile(rf"\b(?:{_NO})\b", re.IGNORECASE)
# A clause that refuses what it names: the person's own words may be said back in one.
_DENIES = re.compile(
    rf"\b(?:{_NO}|not|no|none|never|nothing|cannot|neither|nor)\b|n't\b", re.IGNORECASE
)
_CLAUSE = re.compile(r";|, (?:and|but|so|though|while|which) | and (?:its|the|it|their) |\n")
_UNDECIDED = r"not (?:yet )?(?:been )?decided|undecided|not (?:yet )?(?:been )?accepted"
_SAYS_PROPOSED = re.compile(rf"{_UNDECIDED}|propos\w*|candidate|pending", re.IGNORECASE)
_SAYS_REJECTED = re.compile(r"reject\w*|turned down|ruled (?:that |it )?out", re.IGNORECASE)
_MARKS = {"candidate": _SAYS_PROPOSED, "rejected": _SAYS_REJECTED}
_NEGATED = re.compile(r"\b(?:no|not|never|nothing|without)\b|n't\b", re.IGNORECASE)
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_LENGTH = re.compile(r"(\d+(?:[.,]\d+)*)[\s-]*(km|kilomet\w+|miles?|mi)\b", re.IGNORECASE)
_INCHES = re.compile(
    r"(\d+(?:\.\d+)?)[\s-]*(?:in\b(?!\s+the (?:whole )?network)\.?|inch(?:es)?\b|\")",
    re.IGNORECASE,
)
_IN_NETWORK = re.compile(r"\b(\d+) in the (?:whole )?network\b", re.IGNORECASE)
_IN_STATE = re.compile(
    r"(?<!of the )\b(\d+)(?: sections?)?(?: (?:lies?|is|are|runs?))? in "
    rf"({'|'.join(re.escape(s.name) for s in all_states())})\b"
)
# "How many in Nevada?": none there is said with a nought as well as with "none".
_NOUGHT = re.compile(r"\b(?:0|zero) \w+", re.IGNORECASE)
_COUNT = re.compile(
    r"\b(\d+)(?: of the (\d+))?(?: other| more| attached| proposed| confirmed)? "
    r"(sections?|pipelines?|of them|of these)\b",
    re.IGNORECASE,
)
_COUNT_OF = re.compile(
    r"\b(\d+) of the (\d+)(?=\s*[:;,.]|\s+(?:have|has|are|were|is|was|lie|run)\b)"
)
_DISTANCE = re.compile(
    r"\bwithin (\d+(?:[.,]\d+)*)[\s-]*(km|kilomet\w+|miles?|mi)\b|"
    r"(\d+(?:[.,]\d+)*)[\s-]*(km|kilomet\w+|miles?|mi)\s+(?:or (?:more|less)\s+)?(?:away|apart|from|off)\b",
    re.IGNORECASE,
)
_DECADE = re.compile(r"\b(1[89]\d)0s\b")
_FIRST = re.compile(
    r"first (?:shown|shows|appears?|appeared|drawn|seen)[^.;\n]*?\b(1[89]\d\d)\b|"
    r"\b(1[89]\d\d) map (?:is the first|first shows)",
    re.IGNORECASE,
)
_BUILT = re.compile(
    r"\b(?:built|constructed|completed|laid|build date|decommissioned|abandoned|retired|removed)\b",
    re.IGNORECASE,
)
_YEAR = re.compile(r"\b1[89]\d\d\b")
_SHORT_ID = re.compile(r"\b(?:section|pipeline|line) ([0-9a-f]{8})\b", re.IGNORECASE)
_QUOTED = re.compile(r"[“\"]([^”\"]+)[”\"]")
_NOT_TOUCHING = re.compile(
    r"\bno (?:other )?(?:section|line)s? (?:is|are) drawn touching|\bnot drawn touching\b|"
    r"\b(?:does|do) not touch\b|\bnothing is drawn touching\b",
    re.IGNORECASE,
)
_TOUCHES = re.compile(r"\b(?:is|are) drawn touching\b|\btouch(?:es)? each other\b", re.IGNORECASE)
_PART_OF = re.compile(r"\bpart of\b|\bbelongs to\b|\bin the pipeline\b", re.IGNORECASE)
# Who set or found a value may be named only where the sentence says that.
_BY_WHOM = re.compile(
    r"\b(?:traced|asserted|recorded|set|entered|accepted|found|imported)\b", re.IGNORECASE
)
_ASSERTS = {
    attribute: [
        re.compile(
            rf"\b(?:{noun})s?\b[^.;\n]*?(?:\b(?:is|was|are|were)\b|:)\s+(?P<v>[^;\n]+)",
            re.IGNORECASE,
        ),
        re.compile(rf"\b(?:{passive}) (?P<v>[^;\n]+)", re.IGNORECASE),
        re.compile(rf"(?P<v>[^;\n,]+?) (?:{active})\b(?! by)", re.IGNORECASE),
    ]
    for attribute, noun, passive, active in (
        ("owner", "owner", "owned by", "owns|owned"),
        ("operator", "operator", "operated by", "operates|operated"),
        ("name", "name", "called|(?<!any )(?<!no )(?<!a )(?<!only )(?<!the )named", "(?!x)x"),
    )
}
# "No pipeline is owned by X", "None is ...": X is denied, not given. Not "No, X owns it".
_OF_NOTHING = re.compile(r"^\W*(?:no (?:other )?(?:sections?|pipelines?)|none)\b", re.IGNORECASE)
# What an asserting phrase may open with when it gives no value of its own.
_NO_VALUE = re.compile(
    r"^\W*(?:not|unknown|undecided|proposed|no\b|none|the pipeline'?s?|its pipeline|that of|"
    r"the same|only|still|also not|who\b|which\b|what\b|it\b|nobody|no one|"
    r"recorded as of\b|recorded\W*$|dated \d|cited (?:to|in|from)\b|\d+ of\b)",
    re.IGNORECASE,
)
_HAVE_NONE = re.compile(r"\b(?:have|has|with) no (?:known |recorded )?$", re.IGNORECASE)
_SUBJECT_ONLY = re.compile(
    r"(?:\b(?:who|which|that|it|nobody|one|whoever|they|the company|the firm)|^)\W*$", re.IGNORECASE
)
# Words a written answer may capitalise that come from no source: the Agent's own, the
# labels of an overview, months, and the points of the compass.
VOCABULARY = {
    "Store", "Studio", "Agent", "Unknown", "I", "My", "Search", "Known", "Proposed", "Not",
    "On", "Sections", "Where", "North", "South", "East", "West", "Owner", "Operator",
    "Diameter", "Name", "Status", "Same", "Different", "Length", "State", "First", "End", "Section", "Pipeline", "United", "States", "Yes", "No",
    *calendar.month_name[1:], *calendar.month_abbr[1:],
}  # fmt: skip
# Words that open a sentence with a capital and name nothing. Any other opening word is
# held to the sheet like a word inside the sentence: "Acme is my best guess."
OPENERS = frozenset(
    [
        "Check",
        "Colouring",
        "Filtering",
        "Grouping",
        "Selecting",
        "Sorting",
        "A",
        "All",
        "Along",
        "Also",
        "An",
        "And",
        "Another",
        "Any",
        "As",
        "At",
        "Because",
        "Before",
        "Besides",
        "Beyond",
        "Both",
        "But",
        "By",
        "Each",
        "Either",
        "Every",
        "For",
        "From",
        "Here",
        "However",
        "If",
        "In",
        "Instead",
        "It",
        "Its",
        "Lines",
        "Most",
        "Neither",
        "Nothing",
        "No",
        "Good",
        "Hello",
        "Hi",
        "Hey",
        "None",
        "Nobody",
        "Of",
        "One",
        "Only",
        "Or",
        "Other",
        "Otherwise",
        "Our",
        "Since",
        "So",
        "Some",
        "That",
        "The",
        "Their",
        "Then",
        "There",
        "These",
        "They",
        "This",
        "Those",
        "Three",
        "Through",
        "Thus",
        "To",
        "Today",
        "Together",
        "Two",
        "Under",
        "Until",
        "We",
        "What",
        "When",
        "Whether",
        "Which",
        "While",
        "Who",
        "With",
        "Within",
        "Without",
        "You",
        "Your",
        "After",
        "Among",
        "Although",
        "Apart",
        "Based",
        "Given",
        "Note",
        "Still",
        "Yet",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
        "Ten",
        "Sources",
        "Several",
        "Many",
        "Per",
        "Is",
        "Are",
        "Was",
        "Were",
        "Has",
        "Have",
        "Does",
        "Do",
        "Can",
        "Could",
        "Would",
        "Should",
        "May",
        "Might",
        "Looking",
        "Waiting",
        "Found",
        "Shown",
        "Drawn",
        "First",
        "Second",
        "Third",
        "Fourth",
        "Fifth",
        "Last",
        "Lastly",
        "Finally",
        "Next",
        "Overall",
        "Between",
        "Across",
        "During",
        "Near",
        "How",
        "Why",
        "Unfortunately",
        "Sorry",
        "Please",
    ]
)
_CLAIM_FIELDS = ("value_text", "value_num", "value_unit", "valid_edtf")
_CITED_FIELDS = ("source_title", "locator", "quote", "published_edtf", "as_of_edtf")
_COMPANY = re.compile(r"\b(?:co|corp|corporation|company|inc|ltd)\b\.?$", re.IGNORECASE)


def _loose(value: str) -> str:
    """A name as it may be said: lower case, no punctuation, no "Co." at the end."""
    plain = re.sub(r"[^\w\s]", "", _COMPANY.sub("", value.strip()).strip().lower())
    return re.sub(r"\s+", " ", plain).strip()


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


def _parts(world: dict[str, Any], line: str, status: str | None = None) -> list[str]:
    return [
        link["from_feature_id"]
        for link in world["links"]
        if link["relation"] == "part_of"
        and link["to_feature_id"] == line
        and status in (None, link["status"])
    ]


def _clauses(text: str) -> list[str]:
    return [c for part in _sentences(text) for c in _CLAUSE.split(part) if c.strip()]


def _sentences(text: str) -> list[str]:
    """Sentences and labelled lines. A full stop inside a name ("Co.") ends nothing: it
    ends a sentence only before a capital that is not part of a name's tail."""
    opener = "|".join(sorted(OPENERS - {"A", "I"}, key=len, reverse=True))
    marked = re.sub(
        rf"\b(Co|Corp|Inc|Ltd|vol|no|p|pp|St|Mt)\.(?![\"”’')\]]*\s+(?:{opener})\b)",
        lambda m: m.group(1) + "\x01",
        text,
    )
    parts = re.split(r"(?<=[.!?])\s+|(?<=[.!?][\"”’')\]])\s+|\n+", marked)
    return [p.replace("\x01", ".").strip() for p in parts if p.strip()]


class Sheet:
    """What can be said of the things asked about, worked out from the world."""

    def __init__(self, world: dict[str, Any], about: list[str]) -> None:
        from evals import judge  # judge calls this module; its helpers are read late

        self.world, self.judge = world, judge
        features = world["features"]
        self.asked = [fid for fid in dict.fromkeys(about) if fid in features]
        self.sections = [f for f in self.asked if features[f].get("kind") == "section"]
        self.lines = [f for f in self.asked if features[f].get("kind") == "line"]
        # The things themselves, a trace merged into one, its pipeline, and an attached
        # pipeline's own sections.
        own: dict[str, None] = {}
        for fid in self.asked:
            own |= dict.fromkeys(scope(world["links"], fid))
            line = line_of(world["links"], fid)
            own |= dict.fromkeys([line] if line else [])
            own |= dict.fromkeys(_parts(world, fid)) if fid in self.lines else {}
        self.own = [f for f in own if f in features]
        # A thing a proposed link ties to one of them (a trace of its end): its facts may
        # be said only as proposed.
        self.proposed = sorted(
            {
                end
                for link in world["links"]
                if link["status"] == "proposed"
                for end in (link["from_feature_id"], link["to_feature_id"])
                if {link["from_feature_id"], link["to_feature_id"]} & set(self.own)
            }
            - set(self.own)
        )
        self.drawn = [row["properties"]["section_id"] for row in world["sections"]]
        self.names = {fid: feature_name(f) for fid, f in features.items()}

    # Per thing -------------------------------------------------------------------------

    def claims(self, fids: list[str], attribute: str | None = None) -> list[dict[str, Any]]:
        return [
            c
            for fid in fids
            for c in self.world["features"][fid]["claims"]
            if attribute in (None, c["attribute_key"])
        ]

    def words(self, fids: list[str]) -> str:
        """Every claim's value, period and source, and what is worked out, for the things."""
        out: list[str] = []
        for claim in self.claims(fids):
            out += [str(claim[k]) for k in _CLAIM_FIELDS if claim.get(k) is not None]
            for cited in claim.get("citations") or []:
                out += [str(cited[k]) for k in _CITED_FIELDS if cited.get(k)]
        routes = [lines for fid in fids if (lines := _routes(self.world, fid))]
        out += sorted({state for lines in routes for state in states_of(lines)})
        out += self.judge._towns_near(self.world, set(fids))
        printings = self.judge._printings(self.world)
        for fid in fids:
            year = self.judge._shown_from(self.world, fid)
            if year:
                out += [str(year), *[str(y) for y in printings if y < year][-1:]]
            gone = self.judge._gone_on(self.world, fid)
            out += [str(gone)] if gone else []
        return " ".join(out)

    def asserters(self, fids: list[str]) -> str:
        return " ".join(str(c.get("asserted_by_name") or "") for c in self.claims(fids))

    def lengths(self, fids: list[str]) -> list[float]:
        each = {fid: _metres(lines) for fid in fids if (lines := _routes(self.world, fid))}
        together = [sum(each[f] for f in group if f in each) for group in (fids, self.asked)]
        gaps = [
            self.judge._gap_km(self.world, a, b) * 1_000
            for a, b in itertools.combinations([f for f in self.sections if f in each], 2)
        ]
        for line in [f for f in fids if self.world["features"][f].get("kind") == "line"]:
            parts = [_metres(_routes(self.world, p)) for p in _parts(self.world, line)]
            together.append(sum(parts))
        return [*each.values(), *together, *gaps]

    def gaps_to(self, fids: list[str]) -> list[float]:
        """Metres as drawn from each section asked about to each other thing spoken of."""
        drawn = [f for f in fids if _routes(self.world, f)]
        return [
            self.judge._gap_km(self.world, a, b) * 1_000
            for a in self.sections
            for b in drawn
            if a != b and _routes(self.world, a)
        ]

    def touching(self, fid: str) -> set[str]:
        return {
            other
            for other in self.drawn
            if other != fid
            and other in self.world["features"]
            and self.judge._touch(self.world, fid, other)
        }

    def counts(self, noun: str) -> set[int]:
        """The counts that can be said of sections, or of pipelines."""
        features = self.world["features"]
        lines = [f for f in features.values() if f.get("kind") == "line"]
        if noun.lower().startswith("pipeline"):
            return set(range(len(lines) + 1))
        counts = {len(self.asked), len(self.sections), len(self.drawn)}
        counts |= {len(self.touching(fid)) for fid in self.sections}
        for line in [f for f in self.own if features[f].get("kind") == "line"]:
            confirmed = len(_parts(self.world, line, "confirmed"))
            total = len(_parts(self.world, line))
            counts |= {total, confirmed, total - confirmed}
        for attribute in ATTRIBUTES:
            lacking = sum(
                1 for f in self.sections if not self.judge._held(self.world, f, attribute)
            )
            counts |= {lacking, len(self.sections) - lacking}
            if not self.asked:  # Nothing attached: the whole network is spoken of.
                across = sum(
                    1 for f in self.drawn if not self.judge._held(self.world, f, attribute)
                )
                counts |= {across, len(self.drawn) - across}
        return counts

    def in_state(self, state: str) -> set[int]:
        """How many of the things asked about, and of the whole network, lie in a state."""
        own = [*self.sections, *(p for line in self.lines for p in _parts(self.world, line))]
        return {
            sum(1 for f in some if state in states_of(_routes(self.world, f)))
            for some in (dict.fromkeys(own), self.drawn)
            if some
        }

    def named_in(self, text: str) -> list[str]:
        """The things a text names, as Studio names them (a capital at a sentence's start
        is the same name)."""
        low = text.lower()
        return [fid for fid, name in self.names.items() if name.lower() in low]

    def sections_named_in(self, text: str) -> list[str]:
        """The sections a text names, leaving out pipelines."""
        features = self.world["features"]
        return [f for f in self.named_in(text) if features[f].get("kind") == "section"]

    def without_names(self, text: str) -> str:
        for name in sorted(self.names.values(), key=len, reverse=True):
            text = re.sub(re.escape(name), " ", text, flags=re.IGNORECASE)
        return text


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"[A-Za-z][A-Za-z'’-]*", text))


def _has_marker(text: str, marker: re.Pattern[str]) -> bool:
    """Does the text say it, and not deny it ("no change is pending", "never rejected")?"""
    for found in marker.finditer(text):
        if re.fullmatch(_UNDECIDED, found.group(0), re.IGNORECASE):
            return True
        before = text[: found.start()].split()[-4:]
        if not _NEGATED.search(" ".join(before)):
            return True
    return False


def _placed(sheet: Sheet, text: str) -> set[int]:
    """How many sections lie in each state the sentence or the question names."""
    return {n for s in all_states() if s.name in text for n in sheet.in_state(s.name)}


def _states_counted(sheet: Sheet, sentence: str) -> set[str]:
    """The names of the states a sentence gives the right number of sections for."""
    told = {int(n) for n in re.findall(r"\b\d+\b", sentence)}
    counted = [s.name for s in all_states() if s.name in sentence]
    return {w for name in counted if told & sheet.in_state(name) for w in _tokens(name)}


@functools.cache
def _lead_words() -> frozenset[str]:
    """The words of code's own lead sentences: a lead said again may open with one."""
    tree = ast.parse(inspect.getsource(leads))
    texts = [n.value for n in ast.walk(tree) if isinstance(n, ast.Constant)]
    return frozenset(w.lower() for t in texts if isinstance(t, str) for w in _tokens(t))


def _unbacked(
    where: str, text: str, sheet: Sheet, question: str, beside: str, cited: list[str]
) -> list[str]:
    """Each sentence against the things it is about."""
    problems = []
    for short in _SHORT_ID.findall(text):
        if not any(short.lower() in name.lower() for name in sheet.names.values()):
            problems.append(f"{where}: names {short}, which is not in store")
    for sentence in _sentences(re.sub(r"(?m)^\s*(?:[-*•]|\d+\.)\s+|\*\*", "", text)):
        named = sheet.named_in(sentence)
        fids = list(dict.fromkeys([*sheet.own, *named, *cited]))
        if _has_marker(sentence, _SAYS_PROPOSED):
            fids += [f for f in sheet.proposed if f not in fids]
        words = f"{sheet.words(fids)} {beside}"
        if _BY_WHOM.search(sentence):
            words += " " + sheet.asserters(fids)
        if _DENIES.search(sentence) or _NOUGHT.search(sentence):
            words += " " + question  # said back to refuse it, never to confirm it
        plain = sheet.without_names(sentence)
        unnamed = sheet.drawn if not named and _THE_OTHERS.search(sentence) else []
        known_numbers = set(_NUMBER.findall(words))
        placed = (
            _placed(sheet, f"{sentence} {question}") if not _OF_A_FACT.search(sentence) else set()
        )
        known_numbers |= {str(n) for n in placed}
        typed: set[str] = set()
        for found in _DISTANCE.finditer(plain):
            told = found.group(1) or found.group(3)
            unit = found.group(2) or found.group(4)
            typed.add(told)
            said_by = f"{beside} {question}"
            size = 1_000.0 if unit.lower().startswith("k") else 1_609.344
            value = float(told.replace(",", ""))
            within = found.group(1) and any(m / size <= value for m in sheet.gaps_to(named))
            if (
                not within
                and not re.search(rf"\b{re.escape(told)}[\s-]*{re.escape(unit)}\b", said_by)
                and not any(
                    abs(value - m / size) <= max(0.6, 0.02 * m / size)
                    for m in [*sheet.lengths(fids), *sheet.gaps_to(fids + unnamed)]
                )
            ):
                problems.append(f"{where}: nothing gave a distance of {told} {unit}")
        plain_lengths = _DISTANCE.sub(" ", plain)
        for told, state in _IN_STATE.findall(sentence):
            typed.add(told)
            if int(told) not in sheet.in_state(state) and told not in _NUMBER.findall(beside):
                problems.append(f"{where}: {told} in {state} is not what the world has")
        plain, plain_lengths = (_IN_STATE.sub(" ", p) for p in (plain, plain_lengths))
        for told in _IN_NETWORK.findall(plain):
            typed.add(told)
            every = sheet.counts("sections") | sheet.counts("pipelines")
            if int(told) not in every and told not in _NUMBER.findall(beside):
                problems.append(f"{where}: {told} in the network is not what the world has")
        for told, of in _COUNT_OF.findall(plain):
            for n in (told, of):
                typed.add(n)
                if int(n) not in sheet.counts("sections") | placed and n not in _NUMBER.findall(
                    beside
                ):
                    problems.append(f"{where}: the count {n} sections is not what the world has")
        for told, unit in _LENGTH.findall(plain_lengths):
            size = 1_000.0 if unit.lower().startswith("k") else 1_609.344
            value = float(told.replace(",", ""))
            typed.add(told)
            shown = told in _NUMBER.findall(beside) and re.search(
                rf"\b{re.escape(unit)}\b", beside, re.IGNORECASE
            )
            # "section 1a2b: about 18 km" beside the one asked about is how far it is.
            long = re.search(rf"\b{re.escape(told)}[\s-]*{re.escape(unit)}\b[^;\n]*\blong\b", plain)
            far = [] if long else sheet.gaps_to(named)
            if not shown and not any(
                abs(value - m / size) <= max(0.6, 0.02 * m / size)
                for m in [*sheet.lengths(fids), *far]
            ):
                problems.append(f"{where}: nothing it speaks of is {told} {unit} long")
        diameters = {
            float(c["value_num"])
            for c in sheet.claims(fids, "diameter")
            if c.get("value_num") is not None
        }
        for told in _INCHES.findall(plain):
            typed.add(told)
            if float(told) not in diameters and told not in _NUMBER.findall(beside):
                problems.append(f"{where}: no diameter claim says {told} in")
        for told, of, noun in _COUNT.findall(plain):
            real = sheet.counts("sections" if "of" in noun.lower() else noun)
            pool = real | sheet.counts("pipelines") if "of" in noun.lower() else real
            for n in filter(None, (told, of)):
                typed.add(n)
                if int(n) not in pool | placed and n not in _NUMBER.findall(beside):
                    problems.append(f"{where}: the count {n} {noun} is not what the world has")
        for found in _FIRST.finditer(plain):
            year = found.group(1) or found.group(2)
            shown = {sheet.judge._shown_from(sheet.world, f) for f in [*sheet.asked, *named]}
            if int(year) not in shown and year not in beside:
                problems.append(f"{where}: nothing it speaks of is first shown in {year}")
        for clause in _clauses(plain):
            if _BUILT.search(clause) and not _DENIES.search(clause):
                periods = " ".join(str(c.get("valid_edtf")) for c in sheet.claims(fids, "status"))
                for year in _YEAR.findall(clause):
                    if year not in periods and year not in beside:
                        problems.append(f"{where}: no status claim dates it to {year}")
        for decade in _DECADE.findall(plain):
            typed.add(f"{decade}0")
            if not any(n.startswith(decade) for n in known_numbers):
                problems.append(f"{where}: the {decade}0s are in nothing it speaks of")
        for number in _NUMBER.findall(plain):
            if number not in known_numbers and number not in typed:
                problems.append(f"{where}: the number {number} is in nothing it speaks of")
        known_words = _tokens(words) | _states_counted(sheet, sentence)
        first = re.match(r"\W*(?:[A-Z][A-Za-z ]{0,14}: )?\W*([A-Z][A-Za-z]*)", plain)
        opening = (first.end(1) - len(first.group(1))) if first else -1
        for found in re.finditer(r"\b[A-Z][A-Za-z]+", plain):
            word = found.group(0)
            if word in VOCABULARY or word in known_words:
                continue
            if found.start() == opening and (
                word in OPENERS
                or word.lower() in _tokens(f"{words} {question}")
                or word.lower() in _lead_words()
            ):
                continue
            problems.append(f"{where}: the name {word!r} is in nothing it speaks of")
    return problems


def _asserted(
    where: str, text: str, sheet: Sheet, beside: str = "", cited: tuple[str, ...] | list[str] = ()
) -> list[str]:
    """An owner, operator or name that is said must be one a claim of that attribute
    gives, of the thing asked about or one the clause names."""
    problems = []
    own_words = _QUOTED.sub(lambda m: m.group(0) if len(m.group(1)) < 40 else " ", text)
    for clause in _clauses(own_words):
        if _NOT_KNOWN.search(clause) or clause.rstrip().endswith("?"):
            continue
        if _OF_NOTHING.search(clause):
            continue
        fids = list(dict.fromkeys([*sheet.own, *sheet.proposed, *sheet.named_in(clause), *cited]))
        for attribute, patterns in _ASSERTS.items():
            values = [
                _loose(str(c["value_text"]))
                for c in sheet.claims(fids, attribute)
                if c.get("value_text")
            ]
            for n, pattern in enumerate(patterns):
                found = pattern.search(clause)
                if not found:
                    continue
                phrase = found.group("v")
                if n == 0 and _HAVE_NONE.search(clause[: found.start()]):
                    continue
                if n == 2 and _SUBJECT_ONLY.search(phrase):
                    continue
                if n < 2 and _NO_VALUE.search(phrase):
                    continue
                said = _loose(sheet.without_names(phrase))
                if n == 2 and not re.search(r"[A-Za-z]", said):
                    continue  # only a thing's name: "Sampletown lateral is called ..."
                capitals = re.findall(r"\b[A-Z][A-Za-z]*", sheet.without_names(phrase))
                # A widget gives values across a set: it backs "2 are owned by ...", never
                # a value said of one section the clause names.
                shown = (
                    not sheet.sections_named_in(clause)
                    and bool(capitals)
                    and set(capitals) <= _tokens(beside)
                )
                if not shown and not any(value and value in _loose(phrase) for value in values):
                    problems.append(f"{where}: says an {attribute} no {attribute} claim gives")
                break
    return list(dict.fromkeys(problems))


def _drawn(where: str, text: str, sheet: Sheet) -> list[str]:
    """What is drawn touching, and which pipeline a section is part of."""
    problems = []
    world = sheet.world
    for clause in _clauses(text):
        named = [f for f in sheet.named_in(clause) if f not in sheet.asked]
        if len(sheet.sections) == 1:
            me = sheet.sections[0]
            touching = sheet.touching(me)
            if _NOT_TOUCHING.search(clause) and not named and touching:
                problems.append(f"{where}: a section is drawn touching it")
            elif "touch" in clause.lower() and not _NOT_TOUCHING.search(clause):
                for other in named:
                    if world["features"][other].get("kind") == "section" and other not in touching:
                        problems.append(f"{where}: {sheet.names[other]} is not drawn touching it")
            if _PART_OF.search(clause):
                mine = line_of(world["links"], me)
                proposed = {
                    link["to_feature_id"]
                    for link in world["links"]
                    if link["relation"] == "part_of"
                    and link["from_feature_id"] == me
                    and link["status"] == "proposed"
                }
                denied = bool(
                    re.search(r"\bnot (?:a )?part of\b|\bin no pipeline\b", clause, re.IGNORECASE)
                )
                for other in named:
                    if world["features"][other].get("kind") != "line":
                        continue
                    if other == mine and denied:
                        problems.append(f"{where}: it is part of {sheet.names[other]}")
                    elif (
                        other in proposed and not denied and not _has_marker(clause, _SAYS_PROPOSED)
                    ):
                        problems.append(f"{where}: the link is proposed, not confirmed")
                    elif other != mine and other not in proposed and not denied:
                        problems.append(f"{where}: it is not part of {sheet.names[other]}")
        elif len(sheet.sections) == 2 and not named:
            touch = sheet.judge._touch(world, *sheet.sections)
            if _NOT_TOUCHING.search(clause) and touch:
                problems.append(f"{where}: the two are drawn touching")
            elif _TOUCHES.search(clause) and not _NOT_TOUCHING.search(clause) and not touch:
                problems.append(f"{where}: the two are not drawn touching")
    return problems


def not_known(text: str) -> set[str]:
    """The attributes a text says are not known (D1): named anywhere in the clause that
    says so."""
    said: set[str] = set()
    for clause in _clauses(text):
        if not _NOT_KNOWN.search(clause):
            continue
        said |= {
            a
            for a, words in ATTRIBUTES.items()
            if re.search(rf"\b(?:{words})\b", clause, re.IGNORECASE)
        }
    return said


def _unknown_held(where: str, text: str, sheet: Sheet) -> list[str]:
    """Not known is untrue when every thing asked about holds a value of its own (or
    through a merged trace, or its pipeline's owner or operator), as for a code-made
    Unknown; said of the section "itself", only its own count. With several attached the sentence may mean some of them, so only "all
    hold it" is a lie."""
    things = sheet.sections or sheet.lines
    if not things:
        return []
    itself = re.search(r"\bitself\b", text, re.IGNORECASE) is not None
    return [
        f"{where}: store does hold an accepted {attribute}"
        for attribute in sorted(not_known(text))
        if all(
            sheet.judge._held(sheet.world, fid, attribute, pipeline=not itself) for fid in things
        )
    ]


def _forms(claim: dict[str, Any]) -> re.Pattern[str] | None:
    """How a claim's value may be written: a name loosely, a number with its unit."""
    if claim.get("value_text"):
        words = _loose(str(claim["value_text"])).split()
        return (
            re.compile(r"\b" + r"\W+".join(map(re.escape, words)) + r"\b", re.IGNORECASE)
            if words
            else None
        )
    if claim.get("value_num") is not None:
        number = re.escape(f"{claim['value_num']:g}")
        return re.compile(
            rf"(?<![\d.]){number}[\s-]*(?:in\b|inch(?:es)?\b|\"|{claim.get('value_unit')}\b)",
            re.IGNORECASE,
        )
    return None


def _undecided_as_decided(where: str, text: str, sheet: Sheet) -> list[str]:
    problems = []
    # A long quotation is the source's own words; a short one is just the value in marks.
    own_words = _QUOTED.sub(lambda m: m.group(1) if len(m.group(1)) < 40 else " ", text)
    for fid in sheet.own:
        claims = [c for f in scope(sheet.world["links"], fid) for c in sheet.claims([f])]
        for claim in claims:
            if (
                claim["status"] not in ("candidate", "rejected")
                or claim["attribute_key"] == "route"
            ):
                continue
            same = lambda c: (c.get("value_text"), c.get("value_num"))
            decided = any(
                c["status"] == "accepted"
                and c["attribute_key"] == claim["attribute_key"]
                and same(c) == same(claim)
                for c in claims
            )
            form = None if decided else _forms(claim)
            if form is None:
                continue
            says = _MARKS[claim["status"]]
            elsewhere = {
                c["status"]
                for f in sheet.own
                if f != fid
                for c in sheet.claims([f])
                if c["attribute_key"] == claim["attribute_key"] and same(c) == same(claim)
            }
            for part in own_words.split(";"):
                masked = form.sub("\x00", part)
                for sentence in _sentences(masked):
                    labelled = (
                        re.match(r"\W*Proposed\b", sentence) and claim["status"] == "candidate"
                    )
                    named = sheet.sections_named_in(sentence)
                    of_another = (
                        bool(named)
                        and fid not in named
                        and any(_has_marker(sentence, _MARKS[s]) for s in elsewhere & {*_MARKS})
                    )
                    marked = labelled or of_another or _has_marker(sentence, says)
                    if "\x00" in sentence and not marked:
                        problems.append(f"{where}: the claim is {claim['status']}, not accepted")
    return list(dict.fromkeys(problems))


def problems(
    where: str,
    statement: dict[str, Any],
    world: dict[str, Any],
    about: list[str],
    question: str,
    beside: str,
) -> list[str]:
    """Every way one written statement says what the world does not back. `question` is
    the person's words; `beside` the code-made statements of the same answer, which are
    checked by their own rules."""
    sheet = Sheet(world, about)
    text = statement["text"]
    of_claim = {c["id"]: fid for fid, f in world["features"].items() for c in f["claims"]}
    cited = [
        of_claim[r["id"]]
        for r in statement.get("refs") or []
        if r.get("type") == "claim" and r.get("id") in of_claim
    ]
    return [
        *_unbacked(where, text, sheet, question, beside, cited),
        *_asserted(where, text, sheet, beside, cited),
        *_drawn(where, text, sheet),
        *_unknown_held(where, text, sheet),
        *_undecided_as_decided(where, text, sheet),
    ]
