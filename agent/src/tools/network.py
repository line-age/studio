"""Looking across the whole network: sections or pipelines that match a rule."""

import json
from typing import Any

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from src.json_types import Json
from src.tools.question import QuestionContext
from src.worked_out import context, counts, network


class WhereArg(BaseModel):
    """One rule on a fact of a section."""

    attribute: str = Field(description="The fact: name, owner, operator, status or diameter.")
    comparison: str = Field(
        description=(
            "is, is_not, contains (words); at_least, at_most, between (a quantity); "
            "unknown, known, proposal_waiting, disagree (any fact, no value)."
        )
    )
    value: str | None = Field(
        default=None, description='What it is compared with, a quantity with its unit: "20 in".'
    )
    value_to: str | None = Field(default=None, description="between: the upper end.")


NO_SUMMARY = (
    "This store does not list the sections' values, so sections cannot be found by "
    "a fact's value here."
)


@tool(response_format="content_and_artifact")
def find_sections(
    runtime: ToolRuntime[QuestionContext, Any],
    lacking: str | None = None,
    first_shown: int | None = None,
    state: str | None = None,
    in_pipeline: bool | None = None,
    proposal_waiting: bool | None = None,
    diameter: str | None = None,
    end: str | None = None,
    longer_than_km: float | None = None,
    shorter_than_km: float | None = None,
    first_shown_from: int | None = None,
    first_shown_to: int | None = None,
    near: str | None = None,
    within_km: float | None = None,
    where: list[WhereArg] | None = None,
) -> tuple[str, Json]:
    """Sections across the whole network that match a rule, counted by code, with
    the first ten named. Nothing needs to be attached. Rules, any of them together:
    `lacking`: a fact no source gives yet, one of name, owner, operator, diameter
    ("how many sections have no owner"); `first_shown`: the year of the map that
    first shows them ("which sections first appear in 1931"); `state`: a US state by
    its full name ("which sections are in Oklahoma"); `in_pipeline`: true for those
    in a pipeline, false for those in none; `proposal_waiting`: true for those with
    a value proposed and not decided yet ("which have a proposal waiting", "what
    should I work on next"); `diameter`: a diameter in inches, as "31 in" ("which
    sections are 31 inch"); `end`: "proposed" for those with an end proposed and not
    decided, "no_longer_shown" for those a later map is confirmed to have dropped;
    `longer_than_km` and `shorter_than_km`: by length as drawn ("sections longer than
    100 km"; give miles as km); `first_shown_from` and `first_shown_to`: a span of
    years of the map that first shows them, both counted, either alone ("first shown
    between 1930 and 1935", "in 1932 or later"); `near`: a US town, with its state
    when the person gives one ("Moffat, Colorado"), and `within_km` the distance the
    person gives, in km ("within 20 km of"; give miles as km), 5 km when they give
    none; `where`: rules on a fact's value, as the section's row shows it now (its
    own, or its pipeline's for name, owner and operator), each with `attribute`
    (name, owner, operator, status, diameter), `comparison` and `value`: words are
    compared by is, is_not, contains ("owned by Example Co.": owner is Example Co.);
    status by is, is_not with one of its words ("decommissioned sections"); a
    quantity by is, at_least, at_most, between with its unit ("at least 20 inch":
    diameter at_least "20 in"); any fact by unknown, known, proposal_waiting,
    disagree, with no value ("sections whose owner is not known, counting the
    pipeline's": owner unknown). With no rule it says how many sections there are. The
    result is one sentence: say it in your own words, with its counts and names as
    given."""
    store, handles, network_key = (
        runtime.context.store,
        runtime.context.handles,
        runtime.context.network,
    )
    if lacking is not None and lacking not in network.LACKABLE:
        return f"lacking is one of {', '.join(network.LACKABLE)}.", {}
    spelled = network.state_named(state) if state else None
    if state and not spelled:
        return f"There is no US state called {state}. Give its full name.", {}
    inches = network.diameter_named(diameter) if diameter else None
    if diameter and not inches:
        return 'Give the diameter in inches, as "31 in".', {}
    if end is not None and end not in network.END_STATUS:
        return "end is proposed or no_longer_shown.", {}
    named = [
        network.where_named(w.attribute, w.comparison, w.value, w.value_to, network_key)
        for w in where or []
    ]
    refused = next((w for w in named if isinstance(w, str)), None)
    if refused:
        return refused, {}
    checked = [w for w in named if not isinstance(w, str)]
    # Sizes that disagree are blank on the row: their sizes are in the summary.
    listing = store.sections(network=network_key, summary=bool(checked) or bool(inches))
    sections = network.sections_of(listing.rows)
    if checked and sections and not any(s.summarised for s in sections):
        return NO_SUMMARY, {}
    # A section with no name, owner or operator of its own reads its pipeline's.
    lines = {}
    if any(w.attribute in network.facts.FROM_PIPELINE for w in checked):
        read = context.read_many(store, sorted({s.line_id for s in sections if s.line_id}))
        lines = {i: network.accepted_by_key(f) for i, f in read.items()}
    town = network.town_named(near, sections, within_km) if near else None
    if isinstance(town, str):
        return town, {}
    cut = listing.cut
    lacking_ids = None
    if lacking:
        missing = store.missing(lacking, network=network_key)
        lacking_ids = {row["section_id"] for row in missing.rows}
        cut = cut or missing.cut
    rules = network.Rules(
        lacking=lacking,
        first_shown=first_shown,
        state=spelled,
        in_pipeline=in_pipeline,
        proposal_waiting=proposal_waiting,
        diameter=inches,
        end=end,
        longer_than_km=longer_than_km,
        shorter_than_km=shorter_than_km,
        first_shown_from=first_shown_from,
        first_shown_to=first_shown_to,
        near=town,
        within_km=network.NEAR_KM if within_km is None else within_km,
        where=tuple(checked),
        lines=lines,
    )
    found, words = network.find(sections, rules, lacking_ids)
    fact = network.network_fact(sections, found, words, cut, handles.worked)
    named = {s.id: s for s in found}
    view = {"worked_out": [{"handle": fact.handle, "text": fact.text}]}
    found_set = network.found_set(sections, found, rules, lacking_ids, cut)
    artifact = {
        "network": len(sections),
        "context_features": [named[i].stub() for i in fact.rests_on],
        "worked_out": [fact.model_dump()],
        # Every section found, for the screen to select (view_flow.py). Not for the model.
        "found": found_set,
    }
    if lacking or any(w.comparison == "unknown" for w in checked):
        # A gap: the sections lacking a fact, as a table with Select (R16), drawn when
        # the draft names the handle.
        artifact["widgets"] = {
            fact.handle: counts.gaps_table(found, found_set["rule"], cut).model_dump(mode="json")
        }
    elif found and (checked or inches):
        # Found by a fact's value ("owned by X"): the sections as a table with Select and
        # Show all (Figma `122:140`). Every other found set keeps its Select button.
        rules_said = [(w.attribute, w.comparison, w.text) for w in checked]
        rules_said += [("diameter", "is", inches)] if inches else []
        table = counts.sections_table(found, found_set["rule"], rules_said, cut)
        artifact["widgets"] = {fact.handle: table.model_dump(mode="json")}
    return json.dumps(view, ensure_ascii=False), artifact


@tool(response_format="content_and_artifact")
def find_pipelines(
    runtime: ToolRuntime[QuestionContext, Any],
    lacking: str | None = None,
    proposed_only: bool | None = None,
) -> tuple[str, Json]:
    """Pipelines across the whole network that match a rule, counted by code, with
    the first ten named. Nothing needs to be attached. Rules, either or both:
    `lacking`: a fact no source gives for the pipeline itself, one of name, owner,
    operator ("which pipelines have no owner"); `proposed_only`: true for pipelines
    that are only proposed, with no section decided yet, false for those with at
    least one section decided. With no rule it says how many pipelines there are.
    Use it for questions about pipelines; find_sections is for sections. The result
    is one sentence: say it in your own words, with its counts and names as given."""
    store, handles, network_key = (
        runtime.context.store,
        runtime.context.handles,
        runtime.context.network,
    )
    if lacking is not None and lacking not in network.PIPELINE_LACKABLE:
        return f"lacking is one of {', '.join(network.PIPELINE_LACKABLE)}.", {}
    links = store.links(relation="part_of")
    counts: dict[str, list[int]] = {}
    for link in links.rows:
        if link["status"] != "rejected":
            tally = counts.setdefault(link["to_feature_id"], [0, 0])
            tally[0 if link["status"] == "confirmed" else 1] += 1
    read = context.read_many(store, list(counts))
    pipelines = sorted(
        (
            network.Pipeline(f, *counts[i])
            for i, f in read.items()
            if f.get("kind") == "line" and (network_key is None or f.get("network") == network_key)
        ),
        key=lambda p: p.name,
    )
    cut = links.cut or len(read) < len(counts)
    fact = network.pipelines_fact(pipelines, lacking, proposed_only, cut, handles.worked)
    by_id = {p.id: p.feature for p in pipelines}
    view = {"worked_out": [{"handle": fact.handle, "text": fact.text}]}
    artifact = {
        "network_pipelines": len(pipelines),
        "context_features": [by_id[i] for i in fact.rests_on],
        "worked_out": [fact.model_dump()],
    }
    return json.dumps(view, ensure_ascii=False), artifact
