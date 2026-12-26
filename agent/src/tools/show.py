"""Drawing any set this question found or read, as the model designs it (plan
2026-12-15-001). The model names the set by its D handle and says what to show; code
fills every value from the set (`worked_out/widget_design.py`)."""

import json
from typing import Annotated, Any, Literal

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import Field

from src.answer.render import feature_name
from src.answer.schemas import WorkedOut
from src.answer.widgets import WidgetSpec
from src.clients.network_words import studio_key
from src.config import REPEAT
from src.json_types import Json
from src.tools.network import NO_SUMMARY
from src.tools.question import DataSet, QuestionContext
from src.worked_out import context, facts, network
from src.worked_out import widget_design as design
from src.worked_out.widget_build import Measure

# Facts a pipeline holds of its own.
PIPELINE_FACTS: list[str] = list(facts.FROM_PIPELINE)
NETWORK = "network"
IN_WORDS = (
    "Nothing was drawn: this question is answered in words, so answer it now. Only when the "
    "person's own words ask for a drawing, call this again with `called_for` true."
)


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {"set_handle": "network", "show_as": ["bars"], "group_by": "owner", "measure": "km"},
            {"set_handle": "D1", "show_as": ["table"], "columns": ["owner", "state"]},
        ]
    },
)
def show(
    runtime: ToolRuntime[QuestionContext, Any],
    set_handle: Annotated[
        str,
        Field(
            description='The set to draw: the D handle a tool gave as `data`, e.g. "D1", or "network" for every section.'
        ),
    ],
    show_as: Annotated[
        list[design.As],
        Field(
            description="One or two; the second draws the same set again. facts is for one line: a section has its card. bars, donut and area need `group_by`; a donut (a pie) has 1 to 4 parts, one when every section is the same; a timeline is for one section, and says who changed the fact in `group_by`."
        ),
    ],
    group_by: Annotated[
        str | None,
        Field(
            description='A fact the message lists for this network, edition, state or line; or "known:" and a fact for how far it is known, e.g. "known:owner". A table with it has a row per group.'
        ),
    ] = None,
    measure: Annotated[Measure, Field(description="What is added up in each group.")] = "sections",
    columns: Annotated[
        list[str] | None,
        Field(
            description='For a table without `group_by`: up to 3, in your order: a fact, edition, length, state, line; for lines also sections. E.g. ["owner", "state"].'
        ),
    ] = None,
    title: Annotated[
        str | None,
        Field(
            description='A short title in your words, e.g. "Who owns what". Checked like your answer.'
        ),
    ] = None,
    top: Annotated[
        int | None,
        Field(
            description="How many of the largest groups to keep, the rest as Others; for a table, how many rows (8 when left out)."
        ),
    ] = None,
    sort: Annotated[
        Literal["size", "name"], Field(description="The order of the groups.")
    ] = "size",
    called_for: Annotated[
        bool,
        Field(
            description='true when the person\'s words ask for a drawing ("chart", "as a table", "list them with their owners"), or ask how something is spread, how it grew or which group has the most. After a count, what is near or find_lines, nothing is drawn without it.'
        ),
    ] = False,
) -> tuple[str, Json]:
    """Draw a chart, a table, facts or a timeline of a set, under your answer. You choose what
    to show; code fills every number and value. It comes back with a handle (W1) and what the
    drawing says. Two drawings are two calls at once.
    Use when: the person asks to chart, draw, "show ... as a table" or break down, how
    something is spread or grew, which group has the most, or which sections a line has.
    Not for: one or two facts, a yes or no, a comparison or what is near: those need no drawing;
    colouring the map (set_style); what the screen's own table lists (set_table)."""
    question = runtime.context
    if question.in_words and not called_for:
        return IN_WORDS, {}
    key = studio_key(group_by.strip().lower()) if group_by else None
    listed = [studio_key(c.strip().lower()) for c in columns or []]
    wanted = set_handle.strip().upper()
    kept = None if wanted == NETWORK.upper() else question.data.get(wanted)
    if kept is None and wanted != NETWORK.upper():
        known = ", ".join(question.data) or "none yet"
        return f"{set_handle} is not a set this question read; the sets are: {known}.", {}
    needs_lines = "facts" in show_as or bool(
        {(key or "").removeprefix(design.KNOWN), *listed} & {*facts.FROM_PIPELINE, design.PIPELINE}
    )
    kept, rows, attributes, features = _rows(question, kept, needs_lines)
    if isinstance(rows, str):
        return rows, {}
    drawn = design.draw_design(
        rows,
        kept.kind,
        kept.about,
        design.Design(
            show=show_as,
            group_by=key,
            measure=measure,
            columns=listed,
            title=title.strip() if title and title.strip() else None,
            top=top,
            sort=sort,
        ),
        attributes,
        features,
        kept.cut,
    )
    if isinstance(drawn, str):
        return drawn, {}
    same = _same_as(drawn.widget.model_dump(mode="json"))
    with question.lock:
        earlier = question.drawn.get(same)
    if earlier is not None:
        handle, spec_id = earlier
        retitled = drawn.widget.model_copy(update={"id": spec_id})
        said = f"This is already drawn as {handle}, under your answer. Use {handle}."
        if not (title and title.strip()):
            return said, {REPEAT: True}
        return said, {
            REPEAT: True,
            "widgets": {handle: retitled.model_dump(mode="json")},
            "titles": {spec_id: drawn.title},
        }
    handle = question.handles.worked()
    with question.lock:
        question.drawn[same] = (handle, drawn.widget.id)
    fact = WorkedOut(handle=handle, what="count", text=drawn.said)
    view = {"worked_out": [{"handle": handle, "text": drawn.said}]}
    artifact: Json = {
        "worked_out": [fact.model_dump()],
        "widgets": {handle: drawn.widget.model_dump(mode="json")},
        # The finding tool's own widget of this set is not drawn beside it.
        "replaces": kept.drawn,
        # Code's own title, put in where the model's does not pass the prose check.
        "titles": {drawn.widget.id: drawn.title},
    }
    return json.dumps(view, ensure_ascii=False), artifact


WHOLE_COLUMNS = ["owner", design.EDITION, "length"]


def table_of(question: QuestionContext, ids: list[str], about: str) -> WidgetSpec | None:
    kept, rows, attributes, features = _rows(question, DataSet("sections", ids, about), True)
    if isinstance(rows, str) or not rows:
        return None
    drawn = design.draw_design(
        rows,
        "sections",
        kept.about,
        design.Design(show=["table"], columns=WHOLE_COLUMNS),
        attributes,
        features,
    )
    return None if isinstance(drawn, str) else drawn.widget


def _same_as(widget: Json) -> str:
    content = {k: v for k, v in widget.items() if k not in ("id", "title")}
    return json.dumps(content, sort_keys=True, ensure_ascii=False)


def _rows(
    question: QuestionContext, kept: DataSet | None, needs_lines: bool
) -> tuple[DataSet, list[design.Row] | str, list[str], list[Json]]:
    """The set (every section when none was named), its rows as each shows itself now,
    the facts this network's rows hold, and the features as store gave them (one read
    whole, for a timeline). A section reads its pipeline's name, owner and operator only
    when they are asked for: that read costs store a request."""
    if kept is not None and kept.kind == "pipelines":
        features = [kept.features[i] for i in kept.ids if i in kept.features]
        return kept, design.pipeline_rows(features, feature_name), PIPELINE_FACTS, features
    listing = question.sections(question.network, True)
    every = network.sections_of(listing.rows)
    if kept is None:
        kept = DataSet("sections", [s.id for s in every], design.NETWORK_ABOUT, cut=listing.cut)
    if every and not any(s.summarised for s in every):
        return kept, NO_SUMMARY, [], []
    by_id = {s.id: s for s in every}
    sections = [by_id[i] for i in kept.ids if i in by_id]
    lines: dict[str, dict[str, list[Json]]] = {}
    names: dict[str, str] = {}
    if needs_lines:
        read = context.read_many(question.store, sorted({s.line_id for s in sections if s.line_id}))
        lines = {i: network.accepted_by_key(f) for i, f in read.items()}
        names = {i: feature_name(f) for i, f in read.items()}
    features = [kept.features[i] for i in kept.ids if i in kept.features]
    rows = design.section_rows(sections, lines, names)
    return kept, rows, network.attributes_for(question.network), features
