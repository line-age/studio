"""Changing how the screen looks, as the person told it to: the map's colours, the table
and where the map is. Nothing is read. Code turns the call into the change Studio makes."""

from typing import Annotated, Any, Literal

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import Field

from src.clients.value_rules import stated_facts
from src.json_types import Json
from src.tools.question import QuestionContext

# What every network's map can be coloured by, beside its own facts.
_ALWAYS = ("first_seen", "last_seen", "state", "length", "line", "traced_by")
_NOT_COLOURED = "name"

LineName = Annotated[
    str | None,
    Field(description='The line by its name or code, e.g. "Alder". Leave out for the attached.'),
]


def _told(words: str, **change: Any) -> tuple[str, Json]:
    return f"Studio does it: {words}.", {"screen": change}


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {"action": "colour_by", "fact": "owner"},
            {"action": "colour", "target": "line", "line_name": "Alder", "colour": "red"},
            {"action": "line_style", "line_name": "Alder", "hidden": True},
        ]
    },
)
def set_style(
    runtime: ToolRuntime[QuestionContext, Any],
    action: Annotated[
        Literal["colour_by", "colour", "line_style"],
        Field(
            description="colour_by: every section by a fact. colour: one set in one colour. "
            "line_style: hide a line or show its name."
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
        Literal["attached", "selection", "line"],
        Field(description="For colour: what to colour. line needs line_name."),
    ] = "attached",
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
    hidden: Annotated[
        bool | None, Field(description="For line_style: true hides the line, false shows it again.")
    ] = None,
    label: Annotated[
        bool | None,
        Field(description="For line_style: true writes its name on the map, false takes it off."),
    ] = None,
) -> tuple[str, Json]:
    """Colour the map, or hide or label a line on it. The change is the whole answer: call
    it once and write nothing after.
    Use when: the person tells you to colour, highlight in a colour, hide or label.
    Not for: a chart (show); which sections are shown or selected (set_filters,
    find_sections)."""
    if action == "colour_by":
        facts = [k for k in stated_facts(runtime.context.network) if k != _NOT_COLOURED]
        if fact not in (*facts, *_ALWAYS):
            can = ", ".join((*facts, *_ALWAYS))
            return f"No colour by {fact}: give `fact` as one of {can}, or say these.", {}
        choice = "pipeline" if fact == "line" else fact.replace("_", " ")
        return _told(f"colour by {fact}", kind="colour_by", choice=choice)
    if action == "colour":
        if target == "line" and not line_name:
            return "Give `line_name`: the line to colour.", {}
        place = {"attached": "", "selection": "selection", "line": line_name or ""}[target]
        said = (colour or "").strip().lower()
        return _told("colour", kind="colour", place=place, colour=said, fade=fade_others)
    if hidden is None and label is None:
        return "Give `hidden` or `label`: what to change on the line.", {}
    return _told("line style", kind="style", place=line_name or "", hidden=hidden, label=label)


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
    group_by: Annotated[
        Literal["first_seen", "state", "traced_by", "length", "proposed_line", "none"] | None,
        Field(description="Group the table by this. none stops grouping."),
    ] = None,
    list_rows: Annotated[
        Literal["all", "unplaced", "line"] | None,
        Field(
            description="What the table lists: every section, those in no line, or one line's "
            "(give line_name, or leave it out for the attached)."
        ),
    ] = None,
    line_name: LineName = None,
) -> tuple[str, Json]:
    """Group the table, or change what it lists. The change is the whole answer: call it
    once and write nothing after.
    Use when: the person tells you to group the table, or to list every section, the
    unplaced ones or one line's.
    Not for: a table or chart in the answer (show); sections by a rule (set_filters,
    find_sections)."""
    if (group_by is None) == (list_rows is None):
        return "Give one of `group_by` and `list_rows`.", {}
    if group_by is not None:
        choice = "proposed_pipeline" if group_by == "proposed_line" else group_by
        return _told(f"group by {group_by}", kind="group", choice=choice)
    choice = "pipeline" if list_rows == "line" else list_rows
    return _told(f"list {list_rows}", kind="choose", choice=choice, place=line_name or "")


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
    action: Annotated[
        Literal["zoom", "open"],
        Field(description="zoom: move the map. open: open a thing to read."),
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
) -> tuple[str, Json]:
    """Move the map, or open a thing on the screen. The change is the whole answer: call it
    once and write nothing after.
    Use when: the person tells you to go to, zoom to, show on the map or open something.
    Not for: finding sections near a town (find_sections with `near`); a question about the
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
    seen = "pipeline" if what == "line" else what
    said = (fact or "").replace("_", " ").lower()
    return _told(f"open {what}", kind="look", what=seen, place=name or "", attribute=said)
