"""Questions across the whole network: which sections match a rule, counted and named.

Worked out by code from store's listing of drawn sections; never a claim. The rule is
said in the sentence, so a count is never read without what was counted. Rules combine
with "and". A listing that was cut off is said to be cut off: a count is never passed
off as the whole when it may not be.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from src.answer.render import feature_name
from src.answer.schemas import WorkedOut
from src.worked_out import geometry, places, states

LACKABLE = ("name", "owner", "operator", "diameter")
# Near a town, unless the person says how far: this many km of the drawn line.
NEAR_KM = 5.0
# How many matching sections are named in the sentence; the rest are counted.
NAMED = 10


class Found:
    """One drawn section, from the rows store lists for it."""

    def __init__(self, section_id: str, rows: list[dict[str, Any]]) -> None:
        props = [r["properties"] for r in rows]
        self.id = section_id
        self.label = next((p["label"] for p in props if p.get("label")), None)
        years = [int(p["time_start"][:4]) for p in props if p.get("time_start")]
        self.first = min(years) if years else None
        self.line_id = next((p["line_id"] for p in props if p.get("line_id")), None)
        self.waiting = any(p.get("has_candidates") for p in props)
        # "30 in; 31 in": every accepted diameter, as store lists them.
        self.diameters = {
            d.strip() for p in props for d in str(p.get("diameter") or "").split(";") if d.strip()
        }
        self.end = next((p["end_status"] for p in props if p.get("end_status")), None)
        self.lines = [line for r in rows for line in geometry.lines_of(r.get("geometry"))]

    @property
    def name(self) -> str:
        return feature_name({"id": self.id, "kind": "section", "label": self.label})

    @property
    def km(self) -> float:
        return geometry.length_m(self.lines) / 1_000

    def stub(self) -> dict[str, Any]:
        """Enough of the section for an answer to name it and link to it."""
        return {"id": self.id, "kind": "section", "label": self.label, "claims": [], "links": []}


def sections_of(rows: list[dict[str, Any]]) -> list[Found]:
    by_id: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        by_id.setdefault(row["properties"]["section_id"], []).append(row)
    return sorted((Found(sid, group) for sid, group in by_id.items()), key=lambda f: f.name)


def state_named(words: str) -> str | None:
    """The state a person named, as the boundaries file spells it; None if there is none."""
    wanted = words.strip().lower()
    return next((s.name for s in states.all_states() if s.name.lower() == wanted), None)


@dataclass(frozen=True)
class Rules:
    """What find_sections was asked for: each rule given narrows the sections, all
    together. `state` and `diameter` are as store spells them (`state_named`,
    `diameter_named`)."""

    lacking: str | None = None
    first_shown: int | None = None
    state: str | None = None
    in_pipeline: bool | None = None
    proposal_waiting: bool | None = None
    diameter: str | None = None
    end: str | None = None
    longer_than_km: float | None = None
    shorter_than_km: float | None = None
    # A span of years of the map that first shows them, either end open.
    first_shown_from: int | None = None
    first_shown_to: int | None = None
    # Near a town: its drawn line within `within_km` of it (`town_named`).
    near: places.Place | None = None
    within_km: float = NEAR_KM


Test = Callable[["Found"], bool]


@dataclass(frozen=True)
class Setting:
    """A rule as a setting of Studio's Filters panel or its switch: which filter, and
    its value or its span. Studio checks it means the same there before it sets it."""

    filter: str
    value: str | None = None
    low: float | None = None
    high: float | None = None


@dataclass(frozen=True)
class Part:
    """One rule given: its words, its test of one section, and the filter that says
    the same on the screen; None when Studio has no such filter."""

    words: str
    test: Test
    setting: Setting | None = None


def parts(rules: Rules, lacking_ids: set[str] | None = None) -> list[Part]:
    """Each rule given, in the order they are said: its words and its test of one
    section. `lacking_ids` are the sections store lists as lacking `rules.lacking`."""
    out: list[Part] = []

    def add(words: str, test: Test, setting: Setting | None = None) -> None:
        out.append(Part(words, test, setting))

    if rules.lacking:
        lacking = lacking_ids or set()
        add(
            f"with no known {rules.lacking}",
            lambda s: s.id in lacking,
            Setting("lacking", value=rules.lacking),
        )
    if rules.first_shown is not None:
        add(
            f"first shown on the {rules.first_shown} map",
            lambda s: s.first == rules.first_shown,
            Setting("first_shown", low=rules.first_shown, high=rules.first_shown),
        )
    if rules.state:
        add(
            f"in {rules.state}",
            lambda s: rules.state in states.states_of(s.lines),
            Setting("state", value=rules.state),
        )
    if rules.in_pipeline is not None:
        add(
            "in a pipeline" if rules.in_pipeline else "in no pipeline",
            lambda s: bool(s.line_id) == rules.in_pipeline,
            # The switch has Unplaced. Its Pipelines side lists pipelines, proposed
            # ones too, and pauses the filters about a section: not the same rule.
            None if rules.in_pipeline else Setting("pipeline", value="none"),
        )
    if rules.proposal_waiting:
        add(
            "with a proposal waiting for a decision",
            lambda s: s.waiting,
            Setting("proposal_waiting"),
        )
    if rules.diameter:
        add(
            f"with a diameter of {rules.diameter}",
            lambda s: rules.diameter in s.diameters,
            Setting("diameter", value=rules.diameter),
        )
    if rules.end:
        add(
            END_WORDS[rules.end],
            lambda s: s.end == END_STATUS[rules.end],
            Setting("proposed_end") if rules.end == "proposed" else None,
        )
    if rules.longer_than_km is not None:
        add(
            f"longer than {rules.longer_than_km:g} km as drawn",
            lambda s: bool(s.lines) and s.km > rules.longer_than_km,
            Setting("length", low=rules.longer_than_km),
        )
    if rules.shorter_than_km is not None:
        add(
            f"shorter than {rules.shorter_than_km:g} km as drawn",
            lambda s: bool(s.lines) and s.km < rules.shorter_than_km,
            Setting("length", high=rules.shorter_than_km),
        )
    if rules.first_shown_from is not None or rules.first_shown_to is not None:
        low, high = rules.first_shown_from, rules.first_shown_to
        if low is not None and high is not None:
            words = f"first shown on a map of {low} to {high}"
        elif low is not None:
            words = f"first shown on a map of {low} or later"
        else:
            words = f"first shown on a map of {high} or earlier"
        add(
            words,
            lambda s: (
                s.first is not None
                and (low is None or s.first >= low)
                and (high is None or s.first <= high)
            ),
            Setting("first_shown", low=low, high=high),
        )
    if rules.near is not None:
        town = rules.near
        near = f"within {rules.within_km:g} km of {town.name}, {places.STATE_NAMES[town.state]} as drawn"
        add(
            near,
            lambda s: (
                bool(s.lines) and geometry.to_line(town.point, s.lines) <= rules.within_km * 1_000
            ),
        )
    return out


def find(
    sections: list[Found], rules: Rules, lacking_ids: set[str] | None = None
) -> tuple[list[Found], list[str]]:
    """The sections every given rule holds for, and the rules in words."""
    given = parts(rules, lacking_ids)
    found = [s for s in sections if all(part.test(s) for part in given)]
    return found, [part.words for part in given]


# The rule said when none was given: every section there is.
EVERY = "in the network"


def found_set(
    sections: list[Found],
    found: list[Found],
    rules: Rules,
    lacking_ids: set[str] | None,
    cut: bool,
) -> dict[str, Any]:
    """The whole found set by id, with its rule in words: what the screen may select.
    Nothing found by several rules together: each rule alone too, so the person sees
    which one emptied it."""
    given = parts(rules, lacking_ids)
    alone = (
        [{"words": p.words, "ids": [s.id for s in sections if p.test(s)]} for p in given]
        if not found and len(given) > 1
        else []
    )
    return {
        "ids": [s.id for s in found],
        "rule": " and ".join(p.words for p in given) or EVERY,
        "parts": alone,
        "cut": cut,
        # Each rule as the filter that says the same on the screen, or none.
        "settings": [{"words": p.words, "setting": p.setting} for p in given],
    }


def town_named(
    words: str, sections: list[Found], within_km: float | None = None
) -> places.Place | str:
    """The town a person named ("Moffat", "Moffat, Colorado", "Moffat, CO"), or why
    there is none. A name in several states is the one near the network, when only one
    is; otherwise the person is asked which."""
    within_km = NEAR_KM if within_km is None else within_km
    name, _, state = (part.strip() for part in words.partition(","))
    group = places.named(name, state or None)
    if not group:
        where = f" in {state}" if state else ""
        return f"There is no town called {name}{where} in the list of US towns."
    if len(group) == 1:
        return group[0]
    lines = [line for s in sections for line in s.lines]
    near = [p for p in group if lines and geometry.to_line(p.point, lines) <= within_km * 1_000]
    if len(near) == 1:
        return near[0]
    states_ = sorted(places.STATE_NAMES[p.state] for p in (near or group))
    listed = ", ".join(states_[:-1]) + " and " + states_[-1]
    return (
        f"There are towns called {name} in {listed}. Ask which, then give it as "
        f'"{name}, {states_[0]}".'
    )


# An end as a person asks for it, as store marks it, and as it is said.
END_STATUS = {"proposed": "proposed", "no_longer_shown": "confirmed"}
END_WORDS = {
    "proposed": "with an end proposed, not decided yet",
    "no_longer_shown": "no longer shown on a later map",
}


def diameter_named(words: str) -> str | None:
    """A diameter as store words it ("31 in"), from "31", "31 in", "31-inch", '31"'."""
    import re

    said = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*(?:-?\s*(?:in|inch|inches|\"))?\.?\s*", words)
    return f"{float(said.group(1)):g} in" if said else None


class Pipeline:
    """One pipeline, with how its sections are linked to it."""

    def __init__(self, feature: dict[str, Any], confirmed: int, proposed: int) -> None:
        self.feature, self.id = feature, feature["id"]
        self.confirmed, self.proposed = confirmed, proposed
        name = feature_name(feature)
        self.name = name if name.startswith("pipeline ") else f"the pipeline {name}"

    def lacks(self, attribute: str) -> bool:
        return not any(
            c["attribute_key"] == attribute and c["status"] == "accepted"
            for c in self.feature.get("claims") or []
        )


PIPELINE_LACKABLE = ("name", "owner", "operator")


def pipelines_fact(
    pipelines: list[Pipeline],
    lacking: str | None,
    proposed_only: bool | None,
    cut: bool,
    handle: Callable[[], str],
) -> WorkedOut:
    """Pipelines that match a rule, counted and named; with no rule, how many there are.
    Only pipelines some section is linked to, or proposed for, can be found."""
    total = len(pipelines)
    found, words = pipelines, []
    if lacking:
        found = [p for p in found if p.lacks(lacking)]
        words.append(f"with no known {lacking}")
    if proposed_only is not None:
        found = [p for p in found if (p.confirmed == 0) == proposed_only]
        words.append(
            "only proposed, with no section decided yet"
            if proposed_only
            else "with at least one section decided"
        )
    if not words:
        only = sum(1 for p in pipelines if p.confirmed == 0)
        text = f"The network has {total} pipelines, {only} of them only proposed."
        named: list[Pipeline] = []
    else:
        text = f"Pipelines {' and '.join(words)}: {len(found)} of the {total} in the network."
        named = found[:NAMED]
        names = ", ".join(p.name for p in named)
        if len(found) == 1:
            text += f" It is {names}."
        elif 1 < len(found) <= NAMED:
            text += f" They are: {names}."
        elif found:
            text += f" The first {NAMED} are: {names}."
    if cut:
        text += " The list was cut off, so there may be more."
    return WorkedOut(handle=handle(), what="network", text=text, rests_on=[p.id for p in named])


def network_fact(
    sections: list[Found],
    found: list[Found],
    words: list[str],
    cut: bool,
    handle: Callable[[], str],
) -> WorkedOut:
    total = len(sections)
    if not words:
        text = f"The network has {total} sections."
        named: list[Found] = []
    else:
        text = f"Sections {' and '.join(words)}: {len(found)} of the {total} in the network."
        named = found[:NAMED]
        names = ", ".join(s.name for s in named)
        if len(found) == 1:
            text += f" It is {names}."
        elif 1 < len(found) <= NAMED:
            text += f" They are: {names}."
        elif found:
            text += f" The first {NAMED} are: {names}."
    if cut:
        text += " The list of sections was cut off, so there may be more."
    return WorkedOut(handle=handle(), what="network", text=text, rests_on=[s.id for s in named])
