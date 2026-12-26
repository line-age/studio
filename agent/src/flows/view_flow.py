"""A change to the view asked for in words: what the screen shows, never the data.

The model reads what the person told the screen to do with a set (filter, select, add,
narrow, take away), however it is put, and says so as find_sections' `then`; the set
that tool found becomes a `view_change` for Studio to make as a click would. A question
has no `then`: it gets the same set as a button under its answer. Code reads, with no
model, what needs none: clear the filters, move the map, open a thing, colour, group,
choose, hide or label. Studio words the line the person reads, with its own counts:
only it knows which sections the screen shows.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal
from uuid import uuid4

from src.answer.schemas import (
    Choose,
    ColourBy,
    ColourSet,
    Fit,
    FoundPart,
    Look,
    MapColour,
    MapView,
    Question,
    Setting,
    Statement,
    Style,
    ViewChange,
)
from src.clients.store_client import objects_in
from src.clients.value_rules import fact_label, fact_words, words_pattern
from src.json_types import Json
from src.worked_out import network, places, states
from src.worked_out.network import Found

Kind = Literal[
    "replace",
    "add",
    "narrow",
    "drop",
    "filter",
    "clear",
    "zoom",
    "look",
    "choose",
    "group",
    "style",
    "colour",
    "colour_by",
]
What = Literal["view", "why_hidden", "section", "sources", "pipeline", "filters"]


@dataclass(frozen=True)
class Intent:
    """What the person told the Agent to do to the view. `place` for zoom; for look,
    `what` to look at, `place` the person's words for the thing, `attribute` the fact
    whose sources are opened."""

    kind: Kind
    place: str = ""
    what: What | None = None
    attribute: str = ""
    # choose: "all", "unplaced" or "pipeline" (named in `place`). group: the fact's key,
    # "none" for no grouping, "" for a fact the table cannot group by.
    choice: str = ""
    # style: what changes on the map. colour: the person's colour word; colour_by: the
    # fact's key in `choice`, "" for a fact the map cannot colour by.
    colour: str = ""
    hidden: bool | None = None
    label: bool | None = None
    # colour: every other line drawn faint.
    fade: bool = False


LINES = {
    # Told to open "this", and nothing is attached.
    "no_thing": (
        "Nothing is attached, so I cannot tell which one. Attach a section, or name it by its code."
    ),
    "no_view": "Studio did not tell me what the screen shows with this question.",
    "no_place": (
        "I can move the map to a US state by its full name, to a town, or to what is "
        "attached. I could not place that."
    ),
    "no_group": (
        "I can group the table by First seen, State, Traced by, Length or Proposed pipeline."
    ),
    "no_pipeline": (
        "Nothing is attached, so I cannot tell which pipeline. Attach one, or name it."
    ),
}

_POLITE = r"(?:(?:please|now|then|and|ok(?:ay)?|so)[,\s]+|(?:can|could|would|will)\s+you\s+(?:please\s+)?)*"
# A greeting before what the person tells the Agent to do ("HI there, can you filter
# ..."): taken off before any command is read, so it opens nothing on its own and a
# question that follows one stays a question.
_GREETING = re.compile(
    r"^(?:(?:hi|hello|hey)(?:\s+there)?|good\s+(?:morning|afternoon|evening))[,.!]*\s+",
    re.IGNORECASE,
)
# Adding or taking away that changes the data, never the selection: a section to or
# from a pipeline by any name ("to a new pipeline", "in Example Gas", "from Example
# Gas"), or a fact or a note of a section ("add a note to S-0142", "remove the owner").
_SELECTION_WORDS = r"(?:the\s+|my\s+)?(?:selection|selected(?:\s+ones)?|these|those|them)\b"
_SECTION_CODES = r"S-\d+(?:\s*(?:,|and|&)\s*S-\d+)*"
# "Include those in Ohio" and "add these in no pipeline" still select; "include S-0142
# in Texas Eastern" names a pipeline.
_A_RULE = (
    r"(?:no\s+(?:pipe)?line\b|"
    + "|".join(re.escape(n) for n in sorted(places.STATE_NAMES.values(), key=len, reverse=True))
    + r")[.!?,\s]*(?:$|(?:and|or|too|as\s+well|please)\b)"
)
_DATA_CHANGE = re.compile(
    # "Line" in a company's name ("to Example Pipe Line Co.") is not a pipeline.
    r"\b(?:to|into|onto)\s+(?:[\w'.&-]+\s+){0,4}(?:pipe)?line\b"
    r"(?!\s+(?:co|company|corp|corporation|inc)\b)|\bto\s+it\b|"
    rf"^{_POLITE}(?:also\s+)?(?:add|include|put)\s+(?:these|those|them|this|it|{_SECTION_CODES})"
    rf"\s+(?:to|into|in)\s+(?!{_SELECTION_WORDS}|{_A_RULE})|"
    rf"^{_POLITE}(?:drop|remove|take\s+out|take\s+away|exclude)\b.*\bfrom\s+(?!{_SELECTION_WORDS})|"
    rf"^{_POLITE}(?:also\s+)?(?:add|include|drop|remove|take\s+(?:out|away))\s+"
    r"(?:a|an|the|its|their|this\s+section's)\s+"
    rf"(?:{words_pattern(fact_words(None))}|note|source|citation|claim|value|status|date|year)s?\b",
    re.IGNORECASE,
)


def changes_the_data(words: str) -> bool:
    """Words that add or take away in the data, not in the selection: code reads no
    selection change in them, and a change it cannot read gets a fixed line."""
    return bool(_DATA_CHANGE.search(" ".join(words.split())))


# Only every filter at once is cleared here: "remove the filter on state" is not this.
# "Filter" and "show only" set the Filters panel and leave the selection (R46). "Show
# me" stays a question: it gets a button.
_CLEAR = re.compile(
    rf"^{_POLITE}(?:clear|reset|remove|drop|turn\s+off|take\s+off)\s+(?:all\s+)?"
    r"(?:(?:of\s+)?(?:the|my|these|those)\s+)?(?:all\s+)?filters?[.!?\s]*$",
    re.IGNORECASE,
)
# Looking, never changing (R54, R55): what the screen shows, why a section is not on it,
# and opening a thing to read. "Show me X" stays a question.
_VIEW = re.compile(
    r"^(?:what\s+am\s+i\s+looking\s+at|what\s+do\s+i\s+see|"
    r"what(?:'s|\s+is)\s+(?:shown\s+)?on\s+(?:the|my)\s+screen|"
    r"(?:which|what)\s+filters?\s+(?:are|is)\s+(?:on|set|in\s+force|active)|"
    r"what(?:'s|\s+is)\s+the\s+(?:switch|view)\s+(?:on|set\s+to)|"
    r"how\s+many\s+(?:sections\s+)?(?:are|have\s+i)\s+selected)[?.!\s]*$",
    re.IGNORECASE,
)
_WHY_HIDDEN = re.compile(
    r"^why\s+(?:can(?:'t|not|\s+not)\s+i|don't\s+i|do\s+i\s+not|am\s+i\s+not)\s+"
    r"(?:see(?:ing)?|find(?:ing)?)\s+(?P<thing>.+?)[?.!\s]*$|"
    r"^why\s+is\s+(?P<other>.+?)\s+(?:hidden|missing|not\s+(?:shown|visible|drawn|listed|"
    r"on\s+(?:the\s+)?(?:map|screen|list)))[?.!\s]*$",
    re.IGNORECASE,
)
_OPEN_FILTERS = re.compile(
    rf"^{_POLITE}(?:open|show)\s+(?:the\s+|my\s+)?filters?(?:\s+panel)?[.!\s]*$", re.IGNORECASE
)
_SOURCES = re.compile(
    rf"^{_POLITE}(?:open|show(?:\s+me)?)\s+(?:the\s+)?sources?\s+(?:for|of|behind)\s+"
    r"(?P<fact>.+?)[.!?\s]*$",
    re.IGNORECASE,
)
# "its owner", "the owner of S-0142", "S-0142's owner", "the owner".
_FACT_OF = re.compile(
    r"^(?:(?:the|its|this\s+section's|their)\s+)?(?P<attribute>.+?)\s+(?:of|for|on)\s+(?P<thing>.+)$",
    re.IGNORECASE,
)
_THINGS_FACT = re.compile(r"^(?P<thing>.+?)(?:'s|’s)\s+(?P<attribute>.+)$", re.IGNORECASE)
_OPEN = re.compile(rf"^{_POLITE}open\s+(?:up\s+)?(?P<thing>.+?)[.!?\s]*$", re.IGNORECASE)
_A_PIPELINE = re.compile(r"^(?:the\s+|this\s+|that\s+|its\s+)?(?:pipe)?line\b\s*", re.IGNORECASE)
_A_SECTION = re.compile(r"^(?:the\s+|this\s+|that\s+)?section\b\s*", re.IGNORECASE)
_ZOOM = re.compile(
    rf"^{_POLITE}(?:zoom|pan|fly|go|jump|move(?:\s+the\s+map)?|take\s+me|centre(?:\s+the\s+map)?|"
    r"center(?:\s+the\s+map)?|fit(?:\s+the\s+map)?)\s+(?:in\s+|out\s+)?(?:to|on|onto|into|over)\s+"
    r"(?P<place>.+?)[.!\s]*$",
    re.IGNORECASE,
)
_HERE = re.compile(
    r"^(?:this|it|that|these|those|them|here)(?:\s+(?:one|section|sections|pipeline|line))?$",
    re.IGNORECASE,
)
_SELECTION = re.compile(
    r"^(?:the\s+|my\s+)?(?:selection|selected(?:\s+(?:ones|sections))?)$", re.IGNORECASE
)
_PLACE_LEAD = re.compile(r"^(?:the\s+)?(?:state\s+of\s+|town\s+of\s+|city\s+of\s+)?", re.IGNORECASE)
# A town is a point: the map shows this far around it, in degrees.
_TOWN_MARGIN = 0.25


# What the table may be grouped by, in the person's words, to the fact's key.
GROUPS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "first_seen",
        re.compile(r"^(?:the\s+)?(?:first\s+(?:seen|shown)|map|edition)s?$", re.IGNORECASE),
    ),
    ("state", re.compile(r"^(?:the\s+)?states?$", re.IGNORECASE)),
    (
        "traced_by",
        re.compile(r"^(?:traced\s+by|tracers?|who\s+traced\s+(?:it|them))$", re.IGNORECASE),
    ),
    ("length", re.compile(r"^(?:the\s+)?length$", re.IGNORECASE)),
    ("proposed_pipeline", re.compile(r"^(?:the\s+)?proposed\s+pipelines?$", re.IGNORECASE)),
)
_GROUP = re.compile(
    rf"^{_POLITE}group\s+(?:the\s+)?(?:table\s+|sections\s+|list\s+)?by\s+(?P<fact>.+?)[.!\s]*$",
    re.IGNORECASE,
)
_UNGROUP = re.compile(
    rf"^{_POLITE}(?:ungroup(?:\s+the\s+table)?|(?:stop|clear|remove|turn\s+off)\s+"
    r"(?:the\s+)?group(?:ing)?|no\s+grouping)[.!\s]*$",
    re.IGNORECASE,
)
_CHOOSE_ALL = re.compile(
    rf"^{_POLITE}(?:choose|pick|show|list)\s+(?:me\s+)?(?:all\s+(?:the\s+)?sections|every\s+section)"
    r"[.!\s]*$",
    re.IGNORECASE,
)
_CHOOSE_UNPLACED = re.compile(
    rf"^{_POLITE}(?:choose|pick|show|list)\s+(?:me\s+)?(?:the\s+)?(?:unplaced(?:\s+sections)?|"
    r"sections\s+in\s+no\s+pipeline)[.!\s]*$",
    re.IGNORECASE,
)
_CHOOSE_PIPELINE = re.compile(
    rf"^{_POLITE}(?:choose|pick(?!\s+out\b))\s+(?P<thing>.+?)(?:\s+in\s+the\s+(?:left\s+)?list)?[.!\s]*$",
    re.IGNORECASE,
)
# The person's colour words, to the colour each is drawn in (KTD9; the owner,
# 2026-12-14: draw the colour asked for). Blue is the deep blue, never the selection's.
COLOURS: dict[str, MapColour] = {
    "red": "red",
    "green": "green",
    "orange": "orange",
    "purple": "purple",
    "violet": "purple",
    "yellow": "yellow",
    "blue": "chart-2",
    "deep blue": "chart-2",
    "dark blue": "chart-2",
    "navy": "chart-2",
    "slate": "chart-3",
    "grey": "chart-3",
    "gray": "chart-3",
    "light blue": "chart-4",
    "sky blue": "chart-4",
    "dark slate": "chart-5",
    "dark grey": "chart-5",
    "dark gray": "chart-5",
    "black": "chart-5",
}
# No colour named, or one the map has no colour for: purple, apart from the map's
# slate lines and the selection's blue.
DEFAULT_COLOUR: MapColour = "purple"
_COLOUR_WORDS = (
    r"(?:deep\s+blue|dark\s+blue|light\s+blue|sky\s+blue|dark\s+slate|dark\s+gr[ae]y|teal|slate|"
    r"brown|pink|olive|navy|red|orange|yellow|green|blue|purple|violet|grey|gray|black|white)"
)
# "can we", "let's", "I want to": a request, as much as "please".
_WE = r"(?:(?:can|could)\s+(?:we|i)\s+|let'?s\s+|i\s+(?:want|would\s+like)\s+to\s+)?"
_FADE = (
    r"(?P<fade>\s*(?:,\s*)?(?:and\s+)?fade\s+(?:out\s+)?(?:the\s+rest|the\s+others|everything\s+else|"
    r"every\s+other\s+line|all\s+the\s+other\s+lines|the\s+other\s+lines))?"
)
_COLOUR = re.compile(
    rf"^{_POLITE}{_WE}(?:colou?r|paint|draw|make|turn|show)\s+(?P<thing>.+?)\s+"
    rf"(?:(?:in|to|as|with)\s+)?(?:the\s+colou?r\s+)?(?P<colour>{_COLOUR_WORDS})"
    rf"(?:\s+(?:colou?r|on\s+the\s+map))?{_FADE}(?:\s+please)?[.!\s]*$",
    re.IGNORECASE,
)
# "Colour the Alder pipeline", "colour this in": a set with no colour named. Not
# "highlight": that selects.
_COLOUR_PLAIN = re.compile(
    rf"^{_POLITE}{_WE}(?:colou?r(?:\s+in)?|paint)\s+(?P<thing>.+?){_FADE}"
    r"(?:\s+please)?[.!\s]*$",
    re.IGNORECASE,
)
# What a plain "colour ..." may not be about: the whole map is coloured by a fact.
_WHOLE_MAP = re.compile(
    r"^(?:the\s+|every\s+|all\s+(?:the\s+)?)?(?:map|lines?|network|sections|pipelines|everything)$",
    re.IGNORECASE,
)
_COLOUR_BY = re.compile(
    rf"^{_POLITE}{_WE}(?:colou?r|paint)\s+(?:in\s+)?(?:the\s+|every\s+|all\s+(?:the\s+)?)?"
    r"(?:map|lines?|sections?|network|pipelines?)?\s*by\s+(?:their\s+|its\s+|the\s+)?"
    r"(?P<fact>.+?)[.!\s]*$",
    re.IGNORECASE,
)
# What the map may be coloured by, in the person's words, to the table's key for it.
COLOUR_BY: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("last_seen", re.compile(r"^last\s+(?:seen|shown)$", re.IGNORECASE)),
    ("pipeline", re.compile(r"^pipelines?$", re.IGNORECASE)),
    *(group for group in GROUPS if group[0] != "proposed_pipeline"),
)
_NOT_COLOURED = "name"
_COLOURED_TOO = ("First seen", "Last seen", "State", "Length", "Pipeline", "Traced by")


def colourable(network: str | None) -> dict[str, str]:
    return {w: k for w, k in fact_words(network).items() if k != _NOT_COLOURED}


def no_colour_by(network: str | None) -> str:
    said = [*(fact_label(k) for k in dict.fromkeys(colourable(network).values())), *_COLOURED_TOO]
    return f"I can colour the map by {', '.join(said[:-1])} or {said[-1]}."


# The thing to colour, past "the" and "pipeline" on either side of its name.
_PIPELINE_AFTER = re.compile(r"\s+(?:pipe)?line$", re.IGNORECASE)
_UNLABEL = re.compile(
    rf"^{_POLITE}(?:hide|remove|drop|take\s+off)\s+(?:the\s+)?(?:labels?|names?)\s+(?:of|on|from|for)\s+"
    r"(?P<thing>.+?)[.!\s]*$",
    re.IGNORECASE,
)
_LABEL = re.compile(
    rf"^{_POLITE}label\s+(?P<thing>.+?)(?:\s+on\s+(?:the\s+map|its\s+lines))?[.!\s]*$",
    re.IGNORECASE,
)
_HIDE = re.compile(
    # "Hide everything except ..." keeps a set: a filter, the model's to read.
    rf"^{_POLITE}hide\s+(?!(?:everything|every\s+\w+|all)\b)"
    r"(?P<thing>.+?)(?:\s+on\s+the\s+map|\s+from\s+the\s+map)?[.!\s]*$",
    re.IGNORECASE,
)
_UNHIDE = re.compile(
    rf"^{_POLITE}(?:unhide\s+(?P<thing>.+?)|show\s+(?P<other>.+?)\s+on\s+the\s+map\s+again)[.!\s]*$",
    re.IGNORECASE,
)


def _read_view(said: str) -> Intent | None:
    """Choosing in the left list, grouping the table, colouring, hiding or labelling a
    pipeline on the map: None for anything else."""
    group = _GROUP.match(said)
    if group:
        fact = group.group("fact").strip()
        key = next((k for k, pattern in GROUPS if pattern.match(fact)), "")
        return Intent("group", choice=key)
    if _UNGROUP.match(said):
        return Intent("group", choice="none")
    if _CHOOSE_ALL.match(said):
        return Intent("choose", choice="all")
    if _CHOOSE_UNPLACED.match(said):
        return Intent("choose", choice="unplaced")
    chosen = _CHOOSE_PIPELINE.match(said)
    if chosen:
        thing = chosen.group("thing")
        return Intent("choose", _thing(_A_PIPELINE.sub("", thing, count=1)), choice="pipeline")
    by = _COLOUR_BY.match(said)
    if by:
        return Intent("colour_by", choice=" ".join(by.group("fact").lower().split()))
    colour = _COLOUR.match(said)
    if colour:
        word = " ".join(colour.group("colour").lower().split())
        thing = colour.group("thing").strip()
        if not _SELECTION.match(thing):
            thing = _thing(_PIPELINE_AFTER.sub("", _A_PIPELINE.sub("", thing, count=1)))
        return Intent("colour", thing, colour=word, fade=bool(colour.group("fade")))
    plain = _COLOUR_PLAIN.match(said)
    if plain and not _WHOLE_MAP.match(plain.group("thing").strip()):
        thing = plain.group("thing").strip()
        if not _SELECTION.match(thing):
            thing = _thing(_PIPELINE_AFTER.sub("", _A_PIPELINE.sub("", thing, count=1)))
        return Intent("colour", thing, colour="", fade=bool(plain.group("fade")))
    unlabel = _UNLABEL.match(said)
    if unlabel:
        return Intent(
            "style", _thing(_A_PIPELINE.sub("", unlabel.group("thing"), count=1)), label=False
        )
    label = _LABEL.match(said)
    if label:
        return Intent(
            "style", _thing(_A_PIPELINE.sub("", label.group("thing"), count=1)), label=True
        )
    unhide = _UNHIDE.match(said)
    if unhide:
        thing = unhide.group("thing") or unhide.group("other")
        return Intent("style", _thing(_A_PIPELINE.sub("", thing, count=1)), hidden=False)
    hide = _HIDE.match(said)
    if hide:
        return Intent(
            "style", _thing(_A_PIPELINE.sub("", hide.group("thing"), count=1)), hidden=True
        )
    return None


_OPENING = re.compile(rf"^{_POLITE}", re.IGNORECASE)
_VERBS = (
    r"colou?r|paint|group|zoom|go|take|move|filter|show|hide|unhide|select|highlight|open|"
    r"clear|list|remove|drop|turn|make|choose|reset|accept|reject|approve"
)
_SHORT_FORMS = "".join(
    rf"(?<!\b{form})"
    for form in ("Co", "Inc", "Ltd", "Corp", "Bros", "Mt", "St", "Ft", "Jr", "Sr", "No")
)
# A verb after "and" is not a capital: "the Bear and Clear Creek line" is one name.
_ALSO = r"(?:(?:and|then|also|please)\s+)*"
_NEXT = (
    rf"(?:[,;&]|\band\b|\bthen\b)\s*{_ALSO}(?=(?:{_VERBS})\s+\S)"
    rf"|{_SHORT_FORMS}\.\s+(?=(?i:{_VERBS})\s+\S)"
)
_AND_ANOTHER = re.compile(rf"\s*(?:{_NEXT})")
# After a comma it may be one, unless a value is being given: "the owner to Smith, Turn & Sons".
_AND_ANOTHER_CAPITAL = re.compile(rf"\s*(?:{_NEXT}|[,;]\s*{_ALSO}(?=(?i:{_VERBS})\s+\S))")
_GIVES_A_VALUE = re.compile(r"^(?:set|rename|make|call|name|add|move|put)\b", re.IGNORECASE)


_QUESTION = (
    r"(?:who|whose|what|which|when|where|why|how|whos|whats|wheres|hows|is|are|was|were|does|do|"
    r"did|has|have|any|explain|describe|compare|(?:tell|give)\s+me|"
    r"(?:can|could)\s+you\s+(?:tell|say)|i(?:\s+want|\s+would\s+like|['’]d\s+like)\s+to\s+know)\b"
)
_ASKS = re.compile(rf"^{_QUESTION}", re.IGNORECASE)
# A question after the change: "zoom to Ohio. Who owns this?" is not a place.
_AND_ASKS = re.compile(
    rf"(?:[.,;:!?&(\n]\s*|\s[-–—]\s+|\b(?:and|then)\s+){_ALSO}{_QUESTION}", re.IGNORECASE
)


def several(words: str) -> list[str]:
    """Each thing the person told the Agent to do, when one message tells several; else []."""
    said = _GREETING.sub("", " ".join(words.split()), count=1)
    said = _OPENING.sub("", said, count=1)
    another = _AND_ANOTHER if _GIVES_A_VALUE.match(said) else _AND_ANOTHER_CAPITAL
    parts = another.split(said)
    return parts if len(parts) > 1 else []


def read_intent(words: str) -> Intent | None:
    """What the person told the Agent to do to the view, or None: a question, or
    anything code cannot place, or several changes in one message (the model's). Only the
    words that open the message count, so "how do I select several sections?" stays a
    question."""
    if several(words):
        return None
    said = _GREETING.sub("", " ".join(words.split()), count=1)
    if _AND_ASKS.search(words.strip()) and not _ASKS.match(said):
        return None
    look = _read_look(said)
    if look is not None:
        return look
    view = _read_view(said)
    if view is not None:
        return view
    zoom = _ZOOM.match(said)
    if zoom:
        return Intent("zoom", zoom.group("place").strip().strip("\"'"))
    if _CLEAR.match(said):
        return Intent("clear")
    return None


def _thing(words: str) -> str:
    """The person's words for a thing, bare: no quotes, "" for "this" and "it"."""
    bare = words.strip().strip("\"'“”")
    return "" if _HERE.match(bare) else bare


def _read_look(said: str) -> Intent | None:
    """Something to look at: the view said back, why a section is hidden, a thing
    opened. None for anything else."""
    if _VIEW.match(said):
        return Intent("look", what="view")
    why = _WHY_HIDDEN.match(said)
    if why:
        thing = why.group("thing") or why.group("other")
        if re.search(r"\b(?:of|for|in|on|with|near)\b", thing, re.IGNORECASE):
            # "Why can't I see the owner of this?" asks about a fact, not the screen.
            return None
        return Intent("look", _thing(_A_SECTION.sub("", thing, count=1)), "why_hidden")
    if _OPEN_FILTERS.match(said):
        return Intent("look", what="filters")
    sources = _SOURCES.match(said)
    if sources:
        fact = sources.group("fact")
        of = _THINGS_FACT.match(fact) or _FACT_OF.match(fact)
        if of:
            thing = _thing(_A_SECTION.sub("", of.group("thing"), count=1))
            return Intent("look", thing, "sources", of.group("attribute").strip().lower())
        attribute = re.sub(r"^(?:the|its)\s+", "", fact, flags=re.IGNORECASE)
        return Intent("look", "", "sources", attribute.strip().lower())
    opened = _OPEN.match(said)
    if opened:
        thing = opened.group("thing")
        if _A_PIPELINE.match(thing):
            return Intent("look", _thing(_A_PIPELINE.sub("", thing, count=1)), "pipeline")
        return Intent("look", _thing(_A_SECTION.sub("", thing, count=1)), "section")
    return None


def look(question: Question, intent: Intent) -> Statement:
    """Something to look at, for Studio to show: no model, no store. The thing is the
    one the person named, for Studio to find by code or name, or the attached one."""
    what = intent.what or "view"
    if what == "view":
        said = _the_view(question)
        return _looked(Look(what="view", said=said), said)
    if what == "filters":
        return _looked(Look(what="filters"), "Opened the Filters panel.")
    section = next((i.id for i in question.about if i.kind == "section" and i.id), None)
    pipeline = next((i.id for i in question.about if i.kind == "pipeline" and i.id), None)
    named = intent.place or None
    if named is None and section is None and (what != "pipeline" or pipeline is None):
        return Statement(kind="refusal", text=LINES["no_thing"])
    seen = Look(
        what=what,
        section_id=None if named else section,
        pipeline_id=None if named or what != "pipeline" else pipeline,
        named=named,
        attribute=intent.attribute or None,
    )
    thing = f'"{named}"' if named else "what is attached"
    text = {
        "why_hidden": f"Asked Studio why {thing} is not on the screen.",
        "section": f"Told Studio to open {thing}.",
        "pipeline": f"Told Studio to open the pipeline of {thing}.",
        "sources": f"Told Studio to open the sources for the {intent.attribute} of {thing}.",
    }[what]
    return _looked(seen, text)


def _looked(seen: Look, text: str) -> Statement:
    view = ViewChange(id=str(uuid4()), told=True, look=seen)
    return Statement(kind="view_change", text=text, view=view)


SWITCH = {"all": "All", "pipelines": "Pipelines", "unplaced": "Unplaced"}


def _the_view(question: Question) -> str:
    """What the screen showed with this question, from what Studio told: its own
    words and counts, said back."""
    view = question.view
    if view is None:
        return LINES["no_view"]
    out: list[str] = []
    if view.chosen:
        out.append(f"The list shows {view.chosen}.")
    elif view.scope:
        out.append(f"The switch is on {SWITCH[view.scope]}.")
    if view.grouped_by:
        out.append(f"The table is grouped by {view.grouped_by}.")
    if view.hidden:
        out.append("Hidden on the map: " + ", ".join(view.hidden) + ".")
    out.append(
        "Filters on: " + "; ".join(view.filters) + "." if view.filters else "No filters are on."
    )
    if view.query:
        out.append(f'The search box holds "{view.query}".')
    if view.map_view:
        out.append(f"The map shows {_where(view.map_view)}.")
    if view.selected:
        n = view.selected
        by = f", by the rule: {view.selected_by}" if view.selected_by else ""
        out.append(f"{n} section{' is' if n == 1 else 's are'} selected{by}.")
    else:
        out.append("Nothing is selected.")
    return " ".join(out)


TOWN_KM = 160


def _where(map_view: MapView) -> str:
    """Where the map is, in words: "around Tulsa, about 80 km across"."""
    if map_view.place in places.STATE_NAMES.values() and map_view.across_km > TOWN_KM:
        at = f"the state of {map_view.place}"
    else:
        at = f"around {map_view.place}" if map_view.place else "a part of the network"
    return f"{at}, about {map_view.across_km} km across"


def note_for(question: Question) -> str:
    """What the model is told about the selection and the map, so "these" and "here"
    have a meaning and "of these, only" can be done. Counts and code's own words only."""
    view = question.view
    if view is None:
        return ""
    out = ""
    if view.selected:
        by = f", selected by the rule: {view.selected_by}" if view.selected_by else ""
        out += (
            f'\n\nOn the screen, {view.selected} sections are selected{by}. "These" and '
            '"of these" mean them. You cannot read them; Studio holds them.'
        )
    if view.filters:
        out += f"\n\nFilters already on: {'; '.join(view.filters)}. A new one adds to them."
    if view.map_view:
        out += (
            f'\n\nThe map shows {_where(view.map_view)}. "Here" and "on the map" mean '
            "that place; you cannot read sections by where the map is."
        )
    elif question.about:
        out += '\n\n"Here" and "near here" mean where the attached things are.'
    return out


# find_sections' `then`, as the kind of change it tells the screen to make.
_TOLD: dict[str, Kind] = {
    "filter": "filter",
    "select": "replace",
    "add": "add",
    "narrow": "narrow",
    "drop": "drop",
}


def told_by(artifact: Json) -> Intent | None:
    """What the person told the screen to do with the set this call found, as the model read
    it from their words (find_sections' `then`). None for a question's call."""
    then = artifact.get("then")
    kind = _TOLD.get(then) if isinstance(then, str) else None
    return Intent(kind) if kind is not None and artifact.get("found") else None


def screen_told(artifact: Json) -> Intent | None:
    """The change a screen tool named (set_style, set_table, move_map)."""
    made = artifact.get("screen")
    return Intent(**made) if made else None


def filters_set(artifact: Json) -> Statement | None:
    """The filters set_filters named, as the change Studio makes: told to, with no
    found set (`found` false); None when it was not called, or refused."""
    made = artifact.get("set_filters")
    if made is None:
        return None
    view = ViewChange(
        id=str(uuid4()),
        told=True,
        rule=made["rule"],
        filter="set",
        settings=[_setting(p) for p in objects_in(made, "settings")],
        found=False,
    )
    return Statement(kind="view_change", text=_said(view), view=view)


def latest_found(artifacts: list[Json]) -> Json | None:
    """The set the last find_sections of this turn found, or None."""
    return next((a["found"] for a in reversed(artifacts) if a.get("found")), None)


def told_change(found: Json, intent: Intent) -> Statement:
    """The view change the person told the screen to make with a found set, for Studio
    to make at once; each rule alone goes too, when together they found nothing."""
    return _change(found, intent.kind, objects_in(found, "parts"), told=True)


def offered_change(found: Json, attached: list[str]) -> Statement | None:
    """Asked: the found set as a button, only when it holds something beyond what is
    attached. A search the model ran on its way to an answer, which found nothing or only
    the attached thing, offers nothing (seen live, 2026-12-06: "which pipeline might this
    belong to?" gained "In a pipeline: select 9")."""
    if found["rule"] == network.EVERY or not set(found["ids"]) - set(attached):
        return None
    return _change(found, "replace", [], told=False)


def _change(found: Json, kind: str, parts: list[Json], *, told: bool) -> Statement:
    view = ViewChange(
        id=str(uuid4()),
        told=told,
        # A filter, and any kind that is not a selection, selects nothing.
        select=kind if kind in ("replace", "add", "narrow", "drop") else None,
        section_ids=found["ids"],
        rule=found["rule"],
        cut_short=bool(found.get("cut")),
        parts=[FoundPart(words=p["words"], section_ids=p["ids"]) for p in parts],
        filter="set" if kind == "filter" else None,
        settings=[_setting(p) for p in objects_in(found, "settings")],
    )
    return Statement(kind="view_change", text=_said(view), view=view)


def _setting(part: Json) -> Setting:
    """One part of the rule for Studio: its words, its filter row, and the filter of
    the panel it was before (still read by a Studio of version 3)."""
    setting = part["setting"]
    if setting is None:
        return Setting(words=part["words"], kept="Studio has no filter that says this.")
    row = _row_of(setting)
    return Setting(
        words=part["words"],
        filter=setting.filter,
        value=setting.value,
        low=setting.low,
        high=setting.high,
        fact=row.get("fact"),
        comparison=row.get("comparison"),
        values=row.get("values", []),
        kept=row.get("kept"),
    )


def _row_of(setting: network.Setting) -> Json:
    """The filter row a part's setting says: a rule on an attribute brings its own (a
    company is always a rule on owner); a filter of the panel is turned into the row
    that says the same."""
    if setting.fact is not None or setting.kept is not None:
        return {
            "fact": setting.fact,
            "comparison": setting.comparison,
            "values": list(setting.values),
            "kept": setting.kept,
        }
    span = (
        "between"
        if setting.low is not None and setting.high is not None
        else "at-least"
        if setting.low is not None
        else "at-most"
    )
    match setting.filter:
        case "state":
            return {"fact": "state", "comparison": "is", "values": [setting.value]}
        case "first_shown":
            return {"fact": "first_seen", "comparison": span}
        case "length":
            return {"fact": "length", "comparison": span}
        case "lacking":
            return {"fact": setting.value, "comparison": "unknown"}
        case "proposal_waiting":
            return {"fact": "*", "comparison": "proposal-waiting"}
        case "proposed_end":
            return {"fact": "proposed_end", "comparison": "any-of", "values": ["end", "cut"]}
        case _:
            # In no pipeline: the left list's Unplaced, not a row.
            return {"kept": "Unplaced is chosen in the left list."}


def choose(question: Question, intent: Intent) -> Statement:
    """Choose a row of the left list, for Studio to do as a click would: no model, no
    store. A pipeline is the attached one or the one the person named."""
    if intent.choice in ("all", "unplaced"):
        kind: Literal["all", "unplaced"] = "all" if intent.choice == "all" else "unplaced"
        words = "All sections" if kind == "all" else "Unplaced"
        view = ViewChange(id=str(uuid4()), told=True, choose=Choose(kind=kind))
        return Statement(kind="view_change", text=f"Told Studio to show {words}.", view=view)
    pipeline = _pipeline_of(question)
    named = intent.place or None
    if named is None and pipeline is None:
        return Statement(kind="refusal", text=LINES["no_pipeline"])
    picked = Choose(kind="pipeline", pipeline_id=None if named else pipeline, named=named)
    view = ViewChange(id=str(uuid4()), told=True, choose=picked)
    thing = f'"{named}"' if named else "the attached pipeline"
    return Statement(kind="view_change", text=f"Told Studio to show {thing}.", view=view)


def group(intent: Intent) -> Statement:
    """Group the table by a fact, or not at all, for Studio to do: no model, no store."""
    if not intent.choice:
        return Statement(kind="refusal", text=LINES["no_group"])
    view = ViewChange(id=str(uuid4()), told=True, group=intent.choice)
    said = (
        "Told Studio to stop grouping the table."
        if intent.choice == "none"
        else f"Told Studio to group the table by {intent.choice.replace('_', ' ')}."
    )
    return Statement(kind="view_change", text=said, view=view)


def style(question: Question, intent: Intent) -> Statement:
    """Hide or label one pipeline on the map, for Studio to do: no model, no store. Only
    the part asked for changes. Colour is `colour`'s."""
    pipeline = _pipeline_of(question)
    named = intent.place or None
    if named is None and pipeline is None:
        return Statement(kind="refusal", text=LINES["no_pipeline"])
    drawn = Style(
        pipeline_id=None if named else pipeline,
        named=named,
        hidden=intent.hidden,
        label=intent.label,
    )
    view = ViewChange(id=str(uuid4()), told=True, style=drawn)
    thing = f'"{named}"' if named else "the attached pipeline"
    does = (
        f"hide {thing}"
        if intent.hidden
        else f"show {thing} again"
        if intent.hidden is False
        else f"label {thing}"
        if intent.label
        else f"take the label off {thing}"
    )
    return Statement(kind="view_change", text=f"Told Studio to {does} on the map.", view=view)


def colour(question: Question, intent: Intent) -> Statement:
    """Colour the map, for this person and visit only, for Studio to do: no model, no
    store (KTD9). By a fact: every line by its group. A set: the attached sections, the
    attached pipeline, a pipeline the person named, or the selection, in one colour,
    with every other line faint when they said so. Studio words the line and the
    legend: only it knows what the screen shows."""
    if intent.kind == "colour_by":
        facts = colourable(question.network)
        key = facts.get(intent.choice) or next(
            (k for k, pattern in COLOUR_BY if pattern.match(intent.choice)), None
        )
        if key is None:
            return Statement(kind="refusal", text=no_colour_by(question.network))
        view = ViewChange(id=str(uuid4()), told=True, colour_by=ColourBy(fact=key))
        said = f"Told Studio to colour the map by {key.replace('_', ' ')}."
        return Statement(kind="view_change", text=said, view=view)
    known = COLOURS.get(intent.colour)
    drawn = ColourSet(
        colour=known or DEFAULT_COLOUR,
        fade_others=intent.fade,
        asked=None if known or not intent.colour else intent.colour,
    )
    if _SELECTION.match(intent.place):
        drawn.selection, thing = True, "the selection"
    elif intent.place:
        drawn.named, thing = intent.place, f'"{intent.place}"'
    elif ids := [i.id for i in question.about if i.kind == "section" and i.id]:
        drawn.section_ids, thing = list(dict.fromkeys(ids)), "the attached sections"
    elif pipeline := _pipeline_of(question):
        drawn.pipeline_id, thing = pipeline, "the attached pipeline"
    else:
        # "Colour these blue" with nothing attached: what is selected, as zoom reads it.
        drawn.selection, thing = True, "the selection"
    view = ViewChange(id=str(uuid4()), told=True, colour_set=drawn)
    fade = ", every other line faint" if intent.fade else ""
    said = f"Told Studio to colour {thing} {intent.colour or 'purple'} on the map{fade}."
    return Statement(kind="view_change", text=said, view=view)


def _pipeline_of(question: Question) -> str | None:
    return next((i.id for i in question.about if i.kind == "pipeline" and i.id), None)


def clear() -> Statement:
    """Every filter off, for Studio to do. No model, no store."""
    view = ViewChange(id=str(uuid4()), told=True, filter="clear")
    return Statement(kind="view_change", text="Told Studio to clear the filters.", view=view)


def _said(view: ViewChange) -> str:
    """The change as the chat's history keeps it. Studio shows its own line."""
    if not view.found:
        return f"Told Studio to set its filters: {view.rule.rstrip('.')}."
    n = len(view.section_ids)
    found = f"Found {n} section{'' if n == 1 else 's'} {view.rule}"
    if view.filter == "set":
        return f"{found}, for Studio to set its filters to."
    if not view.told:
        return f"{found}, offered to select."
    does = {
        "replace": "to select",
        "add": "to add to the selection",
        "narrow": "to narrow the selection to",
        "drop": "to take out of the selection",
    }[view.select or "replace"]
    return f"{found}, for Studio {does}."


def zoom(question: Question, place: str, sections: Callable[[], list[Found]]) -> Statement:
    """Move the map: to what is attached, the selection, a state or a town. `sections`
    gives the network's drawn sections when a town's name is in several states (the one
    near the network is meant). No model."""
    if _HERE.match(place):
        ids = list(dict.fromkeys(i.id for i in question.about if i.kind == "section" and i.id))
        pipeline = next((i.id for i in question.about if i.kind == "pipeline" and i.id), None)
        if ids or pipeline:
            return _moved(Fit(section_ids=ids, pipeline_id=None if ids else pipeline))
        return _moved(Fit(selection=True))
    if _SELECTION.match(place):
        return _moved(Fit(selection=True))
    name = _PLACE_LEAD.sub("", place, count=1).strip()
    spelled = network.state_named(name)
    if spelled:
        state = next(s for s in states.all_states() if s.name == spelled)
        return _moved(Fit(place=spelled, bounds=state.bounds))
    town = network.town_named(name, sections()) if name else None
    if isinstance(town, places.Place):
        lon, lat = town.point
        bounds = (lon - _TOWN_MARGIN, lat - _TOWN_MARGIN, lon + _TOWN_MARGIN, lat + _TOWN_MARGIN)
        return _moved(Fit(place=f"{town.name}, {places.STATE_NAMES[town.state]}", bounds=bounds))
    if isinstance(town, str) and town.startswith("There are towns called"):
        # In several states: say which, as find_sections does.
        return Statement(kind="clarify", text=town.split(" Ask which")[0] + " Which one?")
    return Statement(kind="refusal", text=LINES["no_place"])


def _moved(fit: Fit) -> Statement:
    view = ViewChange(id=str(uuid4()), told=True, fit=fit)
    where = fit.place or ("the selection" if fit.selection else "what is attached")
    return Statement(kind="view_change", text=f"Moved the map to {where}.", view=view)
