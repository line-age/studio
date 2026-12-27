"""Changing how the screen looks, as the person told it to: the map's colours, the table
and where the map is. Nothing is read. Code turns the call into the change Studio makes."""

from typing import Annotated, Any, Literal

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import Field

from src.clients.network_words import studio_key
from src.clients.value_rules import stated_facts
from src.json_types import Json
from src.tools.question import AlsoAsked, QuestionContext

_COLOURED = ("first_seen", "last_seen", "state", "length", "line", "traced_by")
_SOURCED = ("first_seen", "last_seen", "status", "build_date")
_GROUPED = (*_COLOURED, "status", "build_date", "proposed_line")

LineName = Annotated[
    str | None,
    Field(
        description='The line by its name or code, e.g. "Alder". Leave out '
        "only when the line itself is attached; for an attached section's line, give its name."
    ),
]


def _facts(runtime: ToolRuntime[QuestionContext, Any], also: tuple[str, ...]) -> tuple[str, ...]:
    stated = (k for k in stated_facts(runtime.context.network) if k != "name")
    return tuple(dict.fromkeys((*stated, *also)))


def _not_held(change: str, name: str, fact: str | None, can: tuple[str, ...]) -> str:
    if not fact:
        return f"Give `{name}`: one of {', '.join(can)}."
    return (
        f"No {change} by {fact}: nothing was changed. When the person asked for a fact that is "
        f"none of these, say you cannot {change} by it, and never {change} by another in its "
        f"place. When it is one of these in other words, give `{name}` as its key: {', '.join(can)}."
    )


def _told(words: str, **change: Any) -> tuple[str, Json]:
    return f"Studio does it: {words}.", {"screen": change}


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {"action": "colour_by", "fact": "owner"},
            {"action": "colour", "target": "line", "line_name": "Alder", "colour": "red"},
            {"action": "hide", "line_name": "Alder"},
        ]
    },
)
def set_style(
    runtime: ToolRuntime[QuestionContext, Any],
    action: Annotated[
        Literal["colour_by", "colour", "hide", "show_again"],
        Field(
            description="colour_by: every section by a fact. colour: one set in one colour. The map holds "
            "one colouring: a new one replaces the last. "
            "hide: take a line off the map. show_again: put a hidden line back."
        ),
    ],
    fact: Annotated[
        str | None,
        Field(
            description="For colour_by: a fact the message lists for this network, or "
            "first_seen, last_seen, state, length, line, traced_by."
        ),
    ] = None,
    target: Annotated[
        Literal["attached", "selection", "line"] | None,
        Field(description="For colour: what to colour. Leave out with line_name: it is that line."),
    ] = None,
    line_name: LineName = None,
    colour: Annotated[
        str | None,
        Field(
            description='For colour: the colour as the person said it, e.g. "light blue". '
            "Leave out when they named none."
        ),
    ] = None,
    fade_others: Annotated[
        bool, Field(description="For colour: true to draw everything else faint.")
    ] = False,
    also_asked: AlsoAsked = False,
) -> tuple[str, Json]:
    """Colour the map, or hide a line on it. The change is the whole
    answer: call it once and write nothing after, unless `also_asked`.
    Use when: the person tells you to colour, highlight in a colour, or hide a line.
    Not for: a chart (show); which sections are shown or selected (set_filters,
    find_sections)."""
    if action == "colour_by":
        can = _facts(runtime, _COLOURED)
        if fact not in can:
            return _not_held("colour", "fact", fact, can), {}
        return _told(
            f"colour by {fact}",
            kind="colour_by",
            choice=studio_key(fact).replace("_", " "),
        )
    if action == "colour":
        if line_name and target not in (None, "line"):
            return f"Give `line_name` or `target` {target}, not both: which one to colour.", {}
        aim = target or ("line" if line_name else "attached")
        if aim == "line" and not line_name:
            return "Give `line_name`, or `target` attached when the line is attached.", {}
        place = {"attached": "", "selection": "selection", "line": line_name or ""}[aim]
        said = (colour or "").strip().lower()
        return _told("colour", kind="colour", place=place, colour=said, fade=fade_others)
    return _told(action, kind="style", place=line_name or "", hidden=action == "hide")


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {"group_by": "state"},
            {"list_rows": "line", "line_name": "Alder"},
        ]
    },
)
def set_table(
    runtime: ToolRuntime[QuestionContext, Any],
    group_by: Annotated[
        str | None,
        Field(
            description="Group the table by this: a fact the message lists for this network, or "
            "first_seen, last_seen, state, length, line, traced_by, status, build_date, "
            "proposed_line. none stops grouping."
        ),
    ] = None,
    list_rows: Annotated[
        Literal["all", "unplaced", "line"] | None,
        Field(
            description="What the table lists: every section, those in no line, or one line's "
            "(give line_name, or leave it out for the attached)."
        ),
    ] = None,
    line_name: LineName = None,
    also_asked: AlsoAsked = False,
) -> tuple[str, Json]:
    """Group the screen's own table, or change what it lists. The change is the whole
    answer: call it once and write nothing after, unless `also_asked`.
    Use when: the person tells you to group the table, or to list every section, the
    unplaced ones or one line's.
    Not for: "show" or "list ... as a table", with the facts to show too, and any chart: those
    are drawn in the answer (show); sections by a rule (set_filters,
    find_sections)."""
    if (group_by is None) == (list_rows is None):
        return (
            "Give one of `group_by` and `list_rows`. Asked to show sections as a table with "
            "some facts: that is `show`, drawn in your answer, and the screen stays."
        ), {}
    if group_by is not None:
        can = (*_facts(runtime, _GROUPED), "none")
        if group_by not in can:
            return _not_held("group", "group_by", group_by, can), {}
        return _told(f"group by {group_by}", kind="group", choice=studio_key(group_by))
    listed = studio_key(list_rows or "")
    return _told(f"list {list_rows}", kind="choose", choice=listed, place=line_name or "")


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {"action": "zoom", "to": "place", "place": "Moffat, Colorado"},
            {"action": "open", "what": "sources", "name": "S-0142", "fact": "owner"},
        ]
    },
)
def move_map(
    runtime: ToolRuntime[QuestionContext, Any],
    action: Annotated[
        Literal["zoom", "open"],
        Field(
            description="zoom: move the map to a state, a town, what is attached or the "
            "selection. open: open a section, a line, sources or the Filters panel; the map goes to "
            "a section or line it opens."
        ),
    ],
    to: Annotated[
        Literal["place", "attached", "selection"] | None,
        Field(description="For zoom: where. place needs `place`."),
    ] = None,
    place: Annotated[
        str | None,
        Field(
            description="For zoom to a place: a US state's full name, or a town with its state, "
            'e.g. "Moffat, Colorado".'
        ),
    ] = None,
    what: Annotated[
        Literal["section", "sources", "line", "filters"] | None,
        Field(description="For open: a section, a fact's sources, a line, or the Filters panel."),
    ] = None,
    name: Annotated[
        str | None,
        Field(
            description='For open: the section or line by its name or code, e.g. "S-0142". '
            "Leave out for the attached."
        ),
    ] = None,
    fact: Annotated[
        str | None, Field(description='For open sources: whose sources, e.g. "owner".')
    ] = None,
    also_asked: AlsoAsked = False,
) -> tuple[str, Json]:
    """Move the map, or open a thing on the screen. The change is the whole
    answer: call it once and write nothing after, unless `also_asked`.
    Use when: the person tells you to go to or zoom to a place, or to go to or open one named
    section or line.
    Not for: any question, "tell me about these" or "where is it" too: the map stays; showing the sections that match a rule (set_filters, find_sections); a question about the
    thing (read_feature)."""
    if action == "zoom":
        if to is None or (to == "place" and not place):
            return "Give `to`, and `place` when it is a place: where to move the map.", {}
        where = {"attached": "this", "selection": "selection", "place": place}[to]
        return _told("zoom", kind="zoom", place=where)
    if what is None:
        return "Give `what`: the kind of thing to open.", {}
    if what == "sources" and not fact:
        return "Give `fact`: whose sources to open.", {}
    sourced = ("name", *_facts(runtime, _SOURCED))
    if what == "sources" and fact not in sourced:
        return f"No sources for {fact}: give `fact` as one of {', '.join(sourced)}.", {}
    said = (fact or "").replace("_", " ").lower()
    return _told(
        f"open {what}",
        kind="look",
        what=studio_key(what),
        place=name or "",
        attribute=said,
    )
