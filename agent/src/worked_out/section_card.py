"""One section's card (Figma `122:140`, "Read store"): each fact as the section's row shows
it now, with how many sources stand behind it, drawn by code from what store holds. The
model never writes it and never names its numbers.

A value is read as Studio's row reads it (`facts.py`, held equal to `facts.ts` by
`contract/fact-cases.json`): the section's own accepted claims, or its pipeline's for a
fact read from there; the latest, or every owner. First and last seen are the maps that
show it, never a build date. Built is read from the status, as the Build date row reads
it. Length is worked out from the line as drawn, and says so. Unknown is never filled: it
is a value of None, and a proposal waiting is counted, never shown as the value."""

import hashlib
import json
from dataclasses import dataclass

from src.answer.render import feature_name, is_traced_as_gone, short_id
from src.answer.widgets import (
    CountMeta,
    FactRow,
    FactsBlock,
    FactsSummary,
    WidgetAction,
    WidgetSpec,
)
from src.clients.store_client import objects_in
from src.clients.value_rules import fact_label, stated_facts
from src.json_types import Json
from src.worked_out import facts, geometry
from src.worked_out.context import map_year, removal_links, route_lines

# The card's title already names the section; Built reads the status.
TITLED = "name"
BUILT = "Built"


def claimed(network: str | None) -> tuple[str, ...]:
    """The facts a card shows a state for: the network's own, from the rules file."""
    return tuple(key for key in stated_facts(network) if key != TITLED)


def label_of(key: str) -> str:
    return BUILT if key == "status" else fact_label(key)


@dataclass
class Card:
    """A section's card, and the facts it leaves Unknown, by store key in the card's
    order: the answer offers a search for the first one cite looks for (`with_search`)."""

    widget: WidgetSpec
    unknown: list[str]


def with_search(widget: WidgetSpec, key: str, offer: str) -> WidgetSpec:
    """The card with "Search for <fact>": a press asks the Agent for the search card
    kept under `offer`, and spends nothing."""
    section = widget.sets["map"]
    action = WidgetAction(id="search", label=f"Search for {label_of(key)}", offer=offer)
    return widget.model_copy(
        update={"actions": [*widget.actions, action], "sets": widget.sets | {"search": section}}
    )


def _plural(n: int, word: str) -> str:
    return f"{n} {word}{'' if n == 1 else 's'}"


def _cited(claim: Json) -> bool:
    return bool(objects_in(claim, "citations"))


def _accepted(features: list[Json]) -> list[Json]:
    """The accepted, cited claims of the section and the traces merged into it, and those
    it has through a confirmed link, newest first: what store's list row holds."""
    own = [
        c
        for f in features
        for c in objects_in(f, "claims")
        if c.get("status") == "accepted" and _cited(c)
    ]
    passed = [
        c
        for c in objects_in(features[0], "inherited_claims")
        if c.get("status") == "accepted" and _cited(c)
    ]
    return sorted([*own, *passed], key=lambda c: c.get("created_at") or "", reverse=True)


def _stated(key: str, claim: Json) -> facts.Stated | None:
    """A claim as the row reads it. A status cited to a map that shows the line says it
    was drawn by then, never that it was built or running."""
    read = facts.stated(key, claim)
    if read is None:
        return None
    on_a_map = any(c.get("role") == "map_shows" for c in objects_in(claim, "citations"))
    return facts.Stated(read.value, read.valid, read.num, read.unit, map_only=on_a_map)


def _sources(claims: list[Json]) -> int:
    """How many sources stand behind these claims, each counted once."""
    return len(
        {
            str(c.get("source_id") or c.get("url") or c.get("source_title"))
            for claim in claims
            for c in objects_in(claim, "citations")
        }
    )


def _waiting(features: list[Json], key: str) -> int:
    """How many proposals for `key` wait for a person, on the section itself."""
    return sum(
        1
        for f in features
        for c in objects_in(f, "claims")
        if c.get("attribute_key") == key and c.get("status") == "candidate"
    )


def _holding(key: str, claims: list[Json]) -> list[Json]:
    """The claims the row shows for `key` now: the latest, or every owner."""
    pairs = [(s, c) for c in claims if (s := _stated(key, c)) is not None]
    by_id = {id(s): c for s, c in pairs}
    held = facts.holding(key, [s for s, _ in pairs])
    return [by_id[id(s)] for s in held if not s.map_only or key != "status"]


def _words(key: str, claims: list[Json]) -> str:
    stated = [s for c in claims if (s := _stated(key, c)) is not None]
    return ", ".join(dict.fromkeys(s.value for s in stated))


def _shown_years(features: list[Json]) -> list[int]:
    """The years of the maps that show the section: its status claims cited to a map."""
    return sorted(
        {
            year
            for f in features
            for claim in objects_in(f, "claims")
            if claim.get("attribute_key") == "status"
            and claim.get("status") == "accepted"
            and (year := map_year(claim, "map_shows"))
        }
    )


def _gone(feature: Json, others: dict[str, Json]) -> tuple[int | None, bool]:
    """The year of the first map a person confirmed no longer shows the whole section,
    and whether such an end is proposed and not decided."""
    year, proposed = None, False
    for link in removal_links(feature):
        gone = others.get(link["from_feature_id"])
        if gone is None or not is_traced_as_gone(gone) or link["relation"] != "same_as":
            continue
        if link["status"] != "confirmed":
            proposed = True
            continue
        year = next(
            (
                y
                for c in objects_in(gone, "claims")
                if c.get("status") != "rejected" and (y := map_year(c, "map_omits"))
            ),
            year,
        )
    return year, proposed


def section_card(
    feature: Json,
    merged: list[Json],
    pipelines: list[Json],
    others: dict[str, Json],
) -> Card:
    """The card of one section: `merged` the traces merged into it, `pipelines` those a
    person confirmed it part of, `others` the features its links reach (read already)."""
    features = [feature, *merged]
    accepted = _accepted(features)
    rows: list[FactRow] = []
    behind: list[Json] = []
    states = {"cited": 0, "proposed": 0, "unknown": 0}

    def state(has_value: bool, waiting: int) -> None:
        states["cited" if has_value else "proposed" if waiting else "unknown"] += 1

    unknown: list[str] = []

    if pipelines:
        rows.append(FactRow(label="Pipeline", value=", ".join(feature_name(p) for p in pipelines)))
    else:
        proposed_in = sum(
            1
            for link in objects_in(feature, "links")
            if link.get("relation") == "part_of" and link.get("status") == "proposed"
        )
        rows.append(
            FactRow(
                label="Pipeline",
                value="In no pipeline",
                note=f"{proposed_in} proposed" if proposed_in else None,
            )
        )

    line_claims = [
        c
        for p in pipelines[:1]
        for c in objects_in(p, "claims")
        if c.get("status") == "accepted" and _cited(c)
    ]
    for key in claimed(feature.get("network")):
        label = fact_label(key)
        own = [c for c in accepted if c.get("attribute_key") == key]
        read_from = own
        if not own and key in facts.FROM_PIPELINE:
            read_from = [c for c in line_claims if c.get("attribute_key") == key]
        held = _holding(key, read_from)
        waiting = _waiting(features, key)
        state(bool(held), waiting)
        if held:
            behind += held
            stated = [s for c in read_from if (s := _stated(key, c)) is not None]
            note = (
                "on the pipeline"
                if read_from is not own
                else "sources disagree"
                if facts.disagree(key, stated)
                else _plural(_sources(held), "source")
            )
            rows.append(FactRow(label=label, value=_words(key, held), note=note))
        else:
            unknown.append(key)
            rows.append(
                FactRow(label=label, value=None, note=f"{waiting} proposed" if waiting else None)
            )

    years = _shown_years(features)
    first_maps = [
        c
        for c in accepted
        if c.get("attribute_key") == "status" and map_year(c, "map_shows") == min(years, default=0)
    ]
    state(bool(years), 0)
    rows.append(
        FactRow(
            label="First seen",
            value=f"{years[0]} edition" if years else None,
            note="1 map" if years else None,
        )
    )
    behind += first_maps[:1]
    gone, end_proposed = _gone(feature, others)
    last = f"{years[-1]} edition, not on {gone}" if years and gone is not None else None
    state(last is not None, 1 if end_proposed else 0)
    rows.append(
        FactRow(
            label="Last seen",
            value=last,
            note="2 maps" if last else "1 proposed" if end_proposed else None,
        )
    )

    status = [c for c in accepted if c.get("attribute_key") == "status"]
    pairs = [(s, c) for c in status if (s := _stated("status", c)) is not None]
    built = facts.build_date([s for s, _ in pairs])
    built_waiting = sum(
        1
        for f in features
        for c in objects_in(f, "claims")
        if c.get("attribute_key") == "status"
        and c.get("status") == "candidate"
        and c.get("value_text") in (facts.UNDER_CONSTRUCTION, facts.OPERATIONAL)
    )
    state(built is not None, built_waiting)
    if built is not None:
        words, read = built
        claims = [c for s, c in pairs if any(s is r for r in read)]
        behind += claims
        rows.append(FactRow(label=BUILT, value=words, note=_plural(_sources(claims), "source")))
    else:
        unknown.append("status")
        rows.append(
            FactRow(
                label=BUILT, value=None, note=f"{built_waiting} proposed" if built_waiting else None
            )
        )

    lines = route_lines(feature)
    km = geometry.length_m(lines) / 1_000 if lines else None
    rows.append(
        FactRow(
            label="Length",
            value=f"{km:,.0f} km" if km is not None else None,
            note="worked out" if km is not None else None,
        )
    )

    claims_behind = list({c.get("id") or id(c): c for c in behind}.values())
    source = (
        f"From store · {_plural(len(claims_behind), 'claim')}, "
        f"{_plural(_sources(claims_behind), 'source')}"
    )
    name = feature_name(feature)
    block = FactsBlock(kind="facts", rows=rows, summary=FactsSummary(**states))
    widget = WidgetSpec(
        id=hashlib.sha256(
            json.dumps(["card", feature["id"], block.model_dump()], sort_keys=True).encode()
        ).hexdigest()[:16],
        tool="store",
        title=name,
        # The code beside a name; a section with no name is called by its code already.
        meta=CountMeta(kind="count", text=short_id(feature["id"]))
        if feature.get("label")
        else None,
        blocks=[block],
        source=source,
        undo=False,
        actions=[WidgetAction(id="map", label="Show on map")],
        sets={"map": [feature["id"]]},
    )
    return Card(widget=widget, unknown=unknown)
