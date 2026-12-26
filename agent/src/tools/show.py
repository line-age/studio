"""Drawing any set this question found or read, as the model designs it (plan
2026-12-15-001). The model names the set by its D handle and says what to show; code
fills every value from the set (`worked_out/widget_design.py`)."""

import json
from typing import Any

from langchain.tools import ToolRuntime
from langchain_core.tools import tool

from src.answer.render import feature_name
from src.answer.schemas import WorkedOut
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


@tool(response_format="content_and_artifact")
def show(
    runtime: ToolRuntime[QuestionContext, Any],
    set_handle: str,
    show_as: list[str],
    group_by: str | None = None,
    measure: Measure = "sections",
    columns: list[str] | None = None,
    title: str | None = None,
    top: int | None = None,
    sort: str = "size",
) -> tuple[str, Json]:
    """Draw a widget for the person from a set this question found or read: code fills
    every number and value, you choose what to show. `set_handle`: a D handle a tool gave
    ("D1"), or "network" for every section. `show_as`: one or two of bars, donut,
    area, table, facts, timeline; the second draws the same set again. `group_by`:
    a fact the message lists for this network, edition, state,
    pipeline, or "known:" and a fact for how far it is known; bars, donut and area need
    it, a table with it has a row per group. `measure`: sections, km or mi. `columns`:
    a table's facts, in your order, at most 3 (edition, length, state, pipeline too;
    for pipelines, sections). `title`: your words, checked like your answer. `top`: the
    largest groups kept, the rest as Others; a table's rows (default 8). `sort`: size
    or name. A donut has 2 to 4 parts; facts and timeline are for one thing; a
    timeline is who changed `group_by` of one section read. Put the handle it gives in
    your refs ({"type": "worked_out", "id": "W1"}) and say what stands out."""
    question = runtime.context
    shown = [s.strip().lower() for s in show_as]
    if any(s not in design.AS for s in shown):
        return "show_as is one or two of: " + ", ".join(design.AS[:-1]) + ".", {}
    if sort not in ("size", "name"):
        return "sort is size or name.", {}
    wanted = set_handle.strip().upper()
    kept = None if wanted == NETWORK.upper() else question.data.get(wanted)
    if kept is None and wanted != NETWORK.upper():
        known = ", ".join(question.data) or "none yet"
        return f"{set_handle} is not a set this question read; the sets are: {known}.", {}
    needs_lines = "facts" in shown or bool(
        {(group_by or "").strip().lower().removeprefix(design.KNOWN), *(columns or [])}
        & {*facts.FROM_PIPELINE, design.PIPELINE}
    )
    kept, rows, attributes, features = _rows(question, kept, needs_lines)
    if isinstance(rows, str):
        return rows, {}
    drawn = design.draw_design(
        rows,
        kept.kind,
        kept.about,
        design.Design(
            show=shown,  # pyright: ignore[reportArgumentType] - checked against AS above
            group_by=group_by.strip().lower() if group_by else None,
            measure=measure,
            columns=[c.strip().lower() for c in columns or []],
            title=title.strip() if title and title.strip() else None,
            top=top,
            sort="name" if sort == "name" else "size",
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
