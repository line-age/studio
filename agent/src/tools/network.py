"""Looking across the whole network: sections or pipelines that match a rule."""

import json
from typing import Annotated, Any, Literal

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import BaseModel, Field

from src.answer.render import feature_name
from src.config import ANSWER_NEXT
from src.json_types import Json
from src.tools.question import After, AlsoAsked, DataSet, QuestionContext
from src.worked_out import context, counts, facts, network
from src.worked_out import widget_design as design


class WhereArg(BaseModel):
    """One rule on a fact of a section, as its row shows it now."""

    attribute: str = Field(
        description="The fact: one the message lists for this network, or status."
    )
    comparison: Literal[
        "is",
        "is_not",
        "contains",
        "at_least",
        "at_most",
        "between",
        "unknown",
        "known",
        "proposal_waiting",
        "disagree",
    ] = Field(
        description="Words: is, is_not, contains (part of a name). Status: is, is_not. A "
        "quantity: is, at_least, at_most, between. Any fact, with no value: unknown, known, "
        "proposal_waiting, disagree."
    )
    value: str | None = Field(
        default=None,
        description='What it is compared with, a quantity with its unit: "20 in", "66 kV".',
    )
    value_to: str | None = Field(default=None, description="For between: the upper end.")


NO_SUMMARY = (
    "This store does not list the sections' values, so sections cannot be found by "
    "a fact's value here."
)


@tool(
    response_format="content_and_artifact",
    extras={
        "input_examples": [
            {"where": [{"attribute": "owner", "comparison": "is", "value": "Sample Gas Co."}]},
            {"state": "Ohio", "in_line": False, "then": "filter"},
            {"near": "Moffat, Colorado", "within_km": 10},
        ]
    },
)
def find_sections(
    runtime: ToolRuntime[QuestionContext, Any],
    lacking: Annotated[
        str | None,
        Field(
            description='Sections with no source for this fact: one the message lists for this network, e.g. "owner".'
        ),
    ] = None,
    first_shown: Annotated[
        int | None, Field(description="The year of the map that first shows them, e.g. 1938.")
    ] = None,
    state: Annotated[
        str | None, Field(description='A US state\'s full name, e.g. "Oklahoma".')
    ] = None,
    in_line: Annotated[
        bool | None, Field(description="true: sections in a line. false: sections in none.")
    ] = None,
    proposal_waiting: Annotated[
        bool | None,
        Field(
            description='true: sections with a value proposed and not decided; also for "what should I work on next".'
        ),
    ] = None,
    end: Annotated[
        Literal["proposed", "no_longer_shown"] | None,
        Field(
            description="proposed: an end proposed, not decided. no_longer_shown: dropped by a later map."
        ),
    ] = None,
    longer_than_km: Annotated[
        float | None, Field(description="Length as drawn, in km; turn miles into km.")
    ] = None,
    shorter_than_km: Annotated[
        float | None, Field(description="Length as drawn, in km; turn miles into km.")
    ] = None,
    first_shown_from: Annotated[
        int | None,
        Field(
            description="With or without first_shown_to: the first year of a span, itself counted."
        ),
    ] = None,
    first_shown_to: Annotated[
        int | None, Field(description="The last year of the span, itself counted.")
    ] = None,
    near: Annotated[
        str | None, Field(description='A US town with its state, e.g. "Moffat, Colorado".')
    ] = None,
    within_km: Annotated[
        float | None,
        Field(
            description="With `near`: how far from the town, in km (5 when left out); turn miles into km."
        ),
    ] = None,
    where: Annotated[
        list[WhereArg] | None, Field(description="Rules on a fact's value, all of which must hold.")
    ] = None,
    count_only: Annotated[
        bool,
        Field(
            description='true when the person asks only how many ("how many have no owner?") or what a filter would show: no table is drawn, and your next step is the answer unless `after` says otherwise. Leave out for "which".'
        ),
    ] = False,
    after: After = "answer",
    then: Annotated[
        Literal["filter", "select", "add", "narrow", "drop"] | None,
        Field(
            description='Only when the person tells the screen to change. filter: see only these ("show only", "hide everything except"). select: pick them out ("highlight"). add: to the selection. narrow: of the selected, only these. drop: out of the selection. For add, narrow and drop give only the new rule. Leave out for a question ("which are in Ohio?", "how many", "how do I filter", "what would I see if").'
        ),
    ] = None,
    also_asked: AlsoAsked = False,
) -> tuple[str, Json]:
    """Sections across the whole network that match every rule given: how many, and the first
    ten by name. With no rule, how many sections there are. Nothing needs to be attached.
    Use when: the person asks which or how many sections, or tells the screen to filter or
    select by a rule. With `then` the set goes to Studio and is the whole answer: call it once
    and write nothing after, unless `also_asked`.
    Not for: lines as wholes (find_lines); a filter Studio has by itself (set_filters); what is
    near a section (find_nearby)."""
    store, handles, network_key = (
        runtime.context.store,
        runtime.context.handles,
        runtime.context.network,
    )
    lackable = network.lackable(network_key)
    if lacking is not None and lacking not in lackable:
        return f"lacking is one of {', '.join(lackable)}.", {}
    spelled = network.state_named(state) if state else None
    if state and not spelled:
        return f"There is no US state called {state}. Give its full name.", {}
    named = [
        network.where_named(w.attribute, w.comparison, w.value, w.value_to, network_key)
        for w in where or []
    ]
    refused = next((w for w in named if isinstance(w, str)), None)
    if refused:
        return refused, {}
    checked = [w for w in named if not isinstance(w, str)]
    # Sizes that disagree are blank on the row: their sizes are in the summary.
    # The summary also says, per fact, which claims wait as Studio counts them.
    plain_is_held = (network_key, False) in runtime.context.listings
    listing = runtime.context.sections(
        network_key,
        bool(checked or proposal_waiting) or (lacking is not None and not plain_is_held),
    )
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
        in_pipeline=in_line,
        proposal_waiting=proposal_waiting,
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
    gaps = {k for k in (lacking, *(w.attribute for w in checked if w.comparison == "unknown")) if k}
    fact.text += network.only_proposed(found, gaps)
    named = {s.id: s for s in found}
    found_set = network.found_set(sections, found, rules, lacking_ids, cut)
    kept = DataSet("sections", found_set["ids"], f"sections {found_set['rule']}", cut=cut)
    view: Json = {
        "worked_out": [{"handle": fact.handle, "text": fact.text}],
    }
    stops = count_only and after == "answer"
    runtime.context.reads_next = runtime.context.reads_next or after == "read"
    if not stops:
        # What `show` draws this set by; a number asked for alone is not drawn.
        view["data"] = runtime.context.keep(kept)
    artifact: Json = {
        ANSWER_NEXT: stops,
        "network": len(sections),
        "context_features": [named[i].stub() for i in fact.rests_on],
        "worked_out": [fact.model_dump()],
        # Every section found, for the screen to select (view_flow.py). Not for the model.
        "found": found_set,
    }
    if then is not None:
        # What the person told the screen to do with the set: the answer is that change.
        artifact["then"] = then
    if gaps and not count_only:
        artifact["widgets"] = {
            fact.handle: counts.gaps_table(found, found_set["rule"], cut).model_dump(mode="json")
        }
    elif found and checked and not count_only:
        # Found by a fact's value ("owned by X"): the sections as a table with Select and
        # Show all (Figma `122:140`).
        rules_said = [(w.attribute, w.comparison, w.text) for w in checked]
        table = counts.sections_table(found, found_set["rule"], rules_said, cut, lines)
        artifact["widgets"] = {fact.handle: table.model_dump(mode="json")}
    elif found and words and then is None and not count_only:
        table = counts.gaps_table(found, found_set["rule"], cut)
        artifact["widgets"] = {fact.handle: table.model_dump(mode="json")}
    if "widgets" in artifact and then is None:
        view["display"] = (
            f"A {'gap ' if gaps else ''}table of these sections appears automatically under "
            "the answer."
        )
    kept.drawn = [fact.handle] if "widgets" in artifact else []
    return json.dumps(view, ensure_ascii=False), artifact


LIKE_IT = 3
# From this many on, lines found come as a table; fewer are named in the sentence.
TABLE_FROM = 4


@tool(response_format="content_and_artifact")
def find_lines(
    runtime: ToolRuntime[QuestionContext, Any],
    owner: Annotated[
        str | None,
        Field(
            description="Lines this company owns now: its whole name, in any capitals. "
            "When none has it, names like it come back with their lines: say them, with no "
            "second call."
        ),
    ] = None,
    lacking: Annotated[
        Literal["name", "owner", "operator"] | None,
        Field(description="Lines with no source of their own for this fact."),
    ] = None,
    proposed_only: Annotated[
        bool | None,
        Field(
            description="true: lines only proposed, with no section decided. false: lines with at least one section decided."
        ),
    ] = None,
    count_only: Annotated[
        bool,
        Field(description="true when the person asks only how many: no table is drawn."),
    ] = False,
    after: After = "answer",
) -> tuple[str, Json]:
    """Lines across the whole network that match every rule given: how many, and the first ten
    by name. With no rule, how many lines there are. Nothing needs to be attached.
    Use when: the person asks which or how many lines as wholes, or you need a line's id.
    Not for: sections (find_sections); "lines" where the message says this network calls a
    line something else: the person may mean sections, so ask which, with no call."""
    store, handles, network_key = (
        runtime.context.store,
        runtime.context.handles,
        runtime.context.network,
    )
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
    owner, like_it = network.owners_named(pipelines, owner) if owner else (None, [])
    fact = network.pipelines_fact(pipelines, lacking, proposed_only, cut, handles.worked, owner)
    by_id = {p.id: p.feature for p in pipelines}
    matching = network.pipelines_matching(pipelines, lacking, proposed_only, owner)
    kept = DataSet(
        "pipelines",
        [p.id for p in matching],
        "pipelines "
        + (
            " and ".join(network.pipeline_rule_words(lacking, proposed_only, owner))
            or "in the network"
        ),
        {p.id: p.feature for p in matching},
    )
    view: Json = {
        "worked_out": [{"handle": fact.handle, "text": fact.text}],
        "data": runtime.context.keep(kept),
    }
    runtime.context.reads_next = runtime.context.reads_next or after == "read"
    likely = [
        network.pipelines_fact(pipelines, lacking, proposed_only, cut, handles.worked, name)
        for name in like_it[:LIKE_IT]
    ]
    if like_it:
        view["owners_like_it"] = like_it
        view["worked_out"] += [{"handle": w.handle, "text": w.text} for w in likely]
    artifact: Json = {
        "network_pipelines": len(pipelines),
        "context_features": [by_id[i] for i in fact.rests_on]
        + [p.feature for p in pipelines if set(like_it) & set(p.owners())],
        "worked_out": [w.model_dump() for w in (fact, *likely)],
        ANSWER_NEXT: after == "answer",
    }
    if len(matching) >= TABLE_FROM and not count_only:
        drawn = design.draw_design(
            design.pipeline_rows([p.feature for p in matching], feature_name),
            "pipelines",
            kept.about,
            design.Design(show=["table"], columns=["owner", "sections"]),
            list(facts.FROM_PIPELINE),
            [p.feature for p in matching],
            cut,
        )
        if not isinstance(drawn, str):
            artifact["widgets"] = {fact.handle: drawn.widget.model_dump(mode="json")}
            kept.drawn = [fact.handle]
            view["display"] = "A table of them appears automatically under the answer."
    return json.dumps(view, ensure_ascii=False), artifact
