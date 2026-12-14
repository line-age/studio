"""Counting the whole network into groups: by a fact, by edition, over time, or by how far
a fact is known (R15, R21). Code counts; the model says the total and what stands out,
and names the count's handle (W1) for the chart to be drawn."""

import json
from typing import Any, Literal

from langchain.tools import ToolRuntime
from langchain_core.tools import tool

from src.json_types import Json
from src.tools.network import NO_SUMMARY
from src.tools.question import QuestionContext
from src.worked_out import context, counts, network

# What a count may be by: a fact a section's row shows, or the map that first shows it.
EDITION = "first_shown"


@tool(response_format="content_and_artifact")
def count_sections(
    runtime: ToolRuntime[QuestionContext, Any],
    by: str,
    measure: Literal["sections", "km", "mi"] = "sections",
    over_editions: bool = False,
) -> tuple[str, Json]:
    """Every section of the network counted into groups by code, drawn for the
    person as a chart. Nothing needs to be attached. `by`: a fact as each section's
    row shows it now (name, owner, operator, status, diameter: "how many sections
    by owner", "km by diameter"), or "first_shown" for the map that first shows
    them ("sections added per edition"). Unknown is always its own group.
    `measure`: "sections" (the default), "km" or "mi" as drawn ("how many km by
    owner"; "mi" when the person asks in miles: code converts, never you).
    `over_editions`: true to split a fact's groups by the map that first shows them
    ("sections added per edition, by owner"). For how far a fact is known ("how
    much of the network has a cited owner", "how many diameters are proposed"),
    `by` is "known:" and the fact, as "known:owner". The result is one sentence
    with its handle (W1): say the total and what stands out in your own words, and
    put the handle in your answer's refs, as {"key": "w1", "type": "worked_out",
    "id": "W1"}, so code draws the chart under it. Never list every group."""
    store, handles, network_key = (
        runtime.context.store,
        runtime.context.handles,
        runtime.context.network,
    )
    key = by.strip().lower()
    known = key.startswith("known:")
    fact = key.removeprefix("known:").strip()
    allowed = network.attributes_for(network_key)
    if key != EDITION and fact not in allowed:
        return f"by is {EDITION}, one of {', '.join(allowed)}, or known: and one of them.", {}
    if key == EDITION and over_editions:
        return "over_editions splits a fact's groups by edition: give a fact for by.", {}
    if known and over_editions:
        return "over_editions does not go with known:.", {}
    listing = store.sections(network=network_key, summary=key != EDITION)
    sections = network.sections_of(listing.rows)
    if key != EDITION and sections and not any(s.summarised for s in sections):
        return NO_SUMMARY, {}
    lines = {}
    if fact in network.facts.FROM_PIPELINE:
        read = context.read_many(store, sorted({s.line_id for s in sections if s.line_id}))
        lines = {i: network.accepted_by_key(f) for i, f in read.items()}
    cut = listing.cut
    if key == EDITION:
        counted = counts.count_by(
            sections,
            counts.by_edition(sections),
            "the map that first shows them",
            measure,
            cut,
            handles.worked,
        )
    elif known:
        groups = counts.how_known(sections, fact, lines)
        counted = counts.count_known(sections, groups, fact, measure, cut, handles.worked)
    else:
        groups = counts.by_fact(sections, fact, lines, measure)
        if over_editions:
            counted = counts.count_over_editions(
                sections, groups, fact, measure, cut, handles.worked
            )
        else:
            counted = counts.count_by(
                sections,
                groups,
                fact,
                measure,
                cut,
                handles.worked,
                several=network.facts.several(fact),
            )
    handle = counted.fact.handle
    view = {"worked_out": [{"handle": handle, "text": counted.fact.text}]}
    artifact = {
        "network": len(sections),
        "worked_out": [counted.fact.model_dump()],
        # Drawn by code under the answer, first when the draft names the handle.
        "widgets": {handle: counted.widget.model_dump(mode="json")},
    }
    return json.dumps(view, ensure_ascii=False), artifact
