"""Sections counted into groups across the whole network (R15, R16, R21): by a fact as
each section's row shows it now, by the map that first shows them, or by how far a fact
is known. Worked out by code from store's listing; never a claim, and a number here
never states a historical fact. Unknown is always its own group. Every count says what it
read and its rule, in its sentence and in its widget's foot.

The widget is built here from the same groups the sentence is made from, so the chart and
the words cannot disagree. The model only names the count's handle (W1)."""

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal

from src.answer.schemas import WorkedOut
from src.answer.widgets import (
    AreaBlock,
    Bar,
    BarsBlock,
    CountMeta,
    DonutBlock,
    DonutPart,
    Point,
    Series,
    SwitchMeta,
    TableBlock,
    WidgetAction,
    WidgetSpec,
)
from src.json_types import Json
from src.worked_out import facts
from src.worked_out.network import Found, claims_of

Measure = Literal["sections", "km", "mi"]
# A mile in km, exactly (the international mile).
KM_PER_MILE = 1.609344
# A pipeline's accepted claims by attribute, by its id: what a section reads from it.
Lines = dict[str, dict[str, list[Json]]]
PartState = Literal["cited", "proposed", "unknown", "other"]

# What a count is read from, and its rules, said short in the foot (Figma `118:3`): the
# sentence says the rest ("counted by code", "as each section's row shows it now").
SOURCE = "From store · every section"
LENGTH_RULE = {"km": "km as drawn", "mi": "miles as drawn"}
EDITION_RULE = "first shown in"
# How many groups the sentence names; the chart folds the rest past seven.
NAMED = 8
# Bars stand upright when every group's name is this short and they all fit
# unfolded; otherwise they lie down (Figma `118:7`).
UPRIGHT_NAME = 6
MOST_BARS = 7
# The largest groups an area over editions keeps as series; the rest are "Others".
AREA_KEPT = 1
# How many sections a table of gaps lists; the rest are counted.
GAP_ROWS = 10
# The Unknown group's label, as the chart's bar reads it.
UNKNOWN = "Unknown"


def _id(*parts: object) -> str:
    """A widget's id, from what it shows: the same count read twice is the same widget,
    and a test that runs it twice sees the same answer."""
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:16]


@dataclass
class Group:
    """One group: its value (None is Unknown) and the sections in it."""

    label: str | None
    sections: list[Found] = field(default_factory=list)

    @property
    def ids(self) -> list[str]:
        return [s.id for s in self.sections]

    @property
    def count(self) -> int:
        return len(self.sections)

    @property
    def km(self) -> float:
        return sum(s.km for s in self.sections)

    def amount(self, measure: Measure) -> float:
        return float(self.count) if measure == "sections" else round(_length(self.km, measure))

    def said(self, measure: Measure = "km") -> str:
        return f"{self.label or UNKNOWN} {_sections(self.count)} ({_long(self.km, measure)})"


def _length(km: float, measure: Measure) -> float:
    """A length as drawn in the measure asked for: miles from km by code, never the model."""
    return km / KM_PER_MILE if measure == "mi" else km


def _long(km: float, measure: Measure) -> str:
    """A length said in words: "12 km", or "7 mi" when miles were asked for."""
    unit = "mi" if measure == "mi" else "km"
    return f"{round(_length(km, measure)):,} {unit}"


def _unit(measure: Measure) -> str:
    return "sections" if measure == "sections" else "mi" if measure == "mi" else "km"


def _title(measure: Measure) -> str:
    return {"sections": "Sections", "km": "Km", "mi": "Miles"}[measure]


def _sections(n: int) -> str:
    return f"{n} section{'' if n == 1 else 's'}"


def _ordered(groups: dict[str | None, Group], measure: Measure) -> list[Group]:
    """Largest first by the measure shown (sections, or km or mi when measuring length),
    by name when equal; Unknown always last."""
    known = sorted(
        (g for label, g in groups.items() if label is not None),
        key=lambda g: (-(g.count if measure == "sections" else g.km), g.label or ""),
    )
    return known + ([groups[None]] if None in groups else [])


def values_of(section: Found, key: str, lines: Lines) -> list[str]:
    """What the row shows for `key` now, as Studio reads it (`facts.ts`): the latest
    claim, or every value of a fact that may hold several. Sizes that disagree keep the
    latest, as the row does (`contract/fact-cases.json`). A status only a map supports
    says the line was drawn, not its state: it is not a value here."""
    holding = facts.holding(key, claims_of(section, key, lines))
    return list(dict.fromkeys(s.value for s in holding if not s.map_only))


def by_fact(
    sections: list[Found], key: str, lines: Lines, measure: Measure = "sections"
) -> list[Group]:
    """One group per value the rows show now; a section with two owners is in both.
    Largest first by `measure`."""
    groups: dict[str | None, Group] = {}
    for section in sections:
        for value in values_of(section, key, lines) or [None]:
            groups.setdefault(value, Group(value)).sections.append(section)
    return _ordered(groups, measure)


def by_edition(sections: list[Found]) -> list[Group]:
    """One group per year of the map that first shows a section, oldest first."""
    groups: dict[str | None, Group] = {}
    for section in sections:
        year = str(section.first) if section.first is not None else None
        groups.setdefault(year, Group(year)).sections.append(section)
    known = sorted(
        (g for label, g in groups.items() if label is not None), key=lambda g: g.label or ""
    )
    return known + ([groups[None]] if None in groups else [])


def how_known(sections: list[Found], key: str, lines: Lines) -> list[Group]:
    """Cited (an accepted value, its own or its pipeline's), only proposed (no accepted
    value, one waiting for a person), and Unknown (neither)."""
    cited, proposed, unknown = Group("cited"), Group("proposed"), Group(None)
    for section in sections:
        if claims_of(section, key, lines):
            cited.sections.append(section)
        elif section.candidates.get(key, 0) > 0:
            proposed.sections.append(section)
        else:
            unknown.sections.append(section)
    return [g for g in (cited, proposed, unknown) if g.count]


@dataclass
class Counted:
    """A count: its sentence, as a worked-out fact, and the widget drawn from it."""

    fact: WorkedOut
    widget: WidgetSpec


def _rules(measure: Measure, *more: str, source: str = SOURCE) -> str:
    length = [LENGTH_RULE[measure]] if measure != "sections" else []
    return " · ".join([source, *more, *length])


def _short(groups: list[Group]) -> bool:
    """Every known group's name fits under an upright bar, and no group folds."""
    return len(groups) <= MOST_BARS and all(
        len(g.label) <= UPRIGHT_NAME for g in groups if g.label is not None
    )


def _select(group: Group | None) -> tuple[list[WidgetAction], dict[str, list[str]]]:
    """The foot's one action, Select n, on one group's sections; none for no group."""
    if group is None or not group.count:
        return [], {}
    return [WidgetAction(id="select", label=f"Select {group.count:,}")], {"select": group.ids}


def _sets(groups: list[Group]) -> dict[str, list[str]]:
    return {g.label or UNKNOWN: g.ids for g in groups}


def _cut(cut: bool) -> str:
    return " The list of sections was cut off, so there may be more." if cut else ""


def count_by(
    sections: list[Found],
    groups: list[Group],
    what: str,
    measure: Measure,
    cut: bool,
    handle: Callable[[], str],
    several: bool = False,
) -> Counted:
    """Sections (or km) by a fact or by edition: bars, a group per row."""
    total = len(sections)
    named = groups[:NAMED]
    rest = len(groups) - len(named)
    text = (
        f"Sections by {what}, counted by code from the {total} in the network: "
        + "; ".join(g.said(measure) for g in named)
        + (f"; and {rest} more groups" if rest else "")
        + "."
        + (" A section with several values is counted under each." if several else "")
        + " Lengths are as drawn."
        + _cut(cut)
    )
    fact = WorkedOut(
        handle=handle(),
        what="count",
        text=text,
        values={"total": str(total), "groups": str(len(groups))},
    )
    unit = _unit(measure)
    rule = EDITION_RULE if what == "the map that first shows them" else None
    # The foot selects the largest group: Unknown only when nothing is known.
    known = [g for g in groups if g.label is not None]
    largest = max(known, key=lambda g: g.count) if known else (groups[0] if groups else None)
    actions, chosen = _select(largest)
    widget = WidgetSpec(
        id=_id("by", what, measure, [(g.label, g.ids) for g in groups]),
        tool="count",
        title=f"{_title(measure)} by {what}",
        meta=SwitchMeta(kind="switch", options=["Chart", "Table"], chosen="Chart"),
        blocks=[
            BarsBlock(
                kind="bars",
                direction="up" if rule or _short(groups) else "across",
                unit=unit,
                rows=[Bar(label=g.label, value=g.amount(measure)) for g in groups],
            )
        ],
        source=_rules(measure, *([rule] if rule else [])),
        undo=False,
        actions=actions,
        sets=_sets(groups) | chosen,
    )
    return Counted(fact, widget)


STATE_OF: dict[str | None, PartState] = {"cited": "cited", "proposed": "proposed", None: "unknown"}
STATE_WORDS = {"cited": "cited", "proposed": "only proposed", None: UNKNOWN}


def count_known(
    sections: list[Found],
    groups: list[Group],
    key: str,
    measure: Measure,
    cut: bool,
    handle: Callable[[], str],
) -> Counted:
    """How far one fact is known: cited, only proposed, Unknown. Parts of one whole, a
    donut when two to four; one part alone is a bar."""
    total = len(sections)
    text = (
        f"The {key} of the {total} sections in the network, counted by code: "
        + "; ".join(
            f"{STATE_WORDS[g.label]} {_sections(g.count)} ({_long(g.km, measure)})" for g in groups
        )
        + ". Lengths are as drawn."
        + _cut(cut)
    )
    fact = WorkedOut(handle=handle(), what="count", text=text, values={"total": str(total)})
    whole = (
        f"{total:,} sections"
        if measure == "sections"
        else _long(sum(g.km for g in groups), measure)
    )
    block = (
        DonutBlock(
            kind="donut",
            total=whole,
            parts=[
                DonutPart(
                    label=STATE_WORDS[g.label].capitalize() if g.label else UNKNOWN,
                    value=g.amount(measure),
                    state=STATE_OF[g.label],
                )
                for g in groups
            ],
        )
        if len(groups) >= 2
        else BarsBlock(
            kind="bars",
            direction="across",
            unit=_unit(measure),
            rows=[
                Bar(label=g.label and STATE_WORDS[g.label], value=g.amount(measure)) for g in groups
            ],
        )
    )
    # The next step after how far a fact is known: select the sections it is Unknown for.
    actions, chosen = _select(next((g for g in groups if g.label is None), None))
    widget = WidgetSpec(
        id=_id("known", key, measure, [(g.label, g.ids) for g in groups]),
        tool="count",
        title=f"How far the {key} is known",
        meta=SwitchMeta(kind="switch", options=["Chart", "Table"], chosen="Chart"),
        blocks=[block],
        source=_rules(measure),
        undo=False,
        actions=actions,
        sets={(STATE_WORDS[g.label].capitalize() if g.label else UNKNOWN): g.ids for g in groups}
        | chosen,
    )
    return Counted(fact, widget)


def count_over_editions(
    sections: list[Found],
    groups: list[Group],
    what: str,
    measure: Measure,
    cut: bool,
    handle: Callable[[], str],
) -> Counted:
    """Sections added per edition, split by a fact: an area over editions, the largest
    value, the others together and Unknown, each a band."""
    kept = [g for g in groups if g.label is not None][:AREA_KEPT]
    others = [g for g in groups if g.label is not None and g not in kept]
    unknown = [g for g in groups if g.label is None]
    bands: list[tuple[str, str, list[Group], Literal["chart-1", "muted", "unknown"]]] = [
        *(("kept", g.label or "", [g], "chart-1") for g in kept),
        *([("others", "Others", others, "muted")] if others else []),
        *([("unknown", UNKNOWN, unknown, "unknown")] if unknown else []),
    ]
    years = sorted({s.first for s in sections if s.first is not None})
    points: list[Point] = []
    for year in years:
        values: dict[str, float] = {}
        for key, _, members, _ in bands:
            mine = [s for g in members for s in g.sections if s.first == year]
            values[key] = (
                float(len(mine))
                if measure == "sections"
                else round(_length(sum(s.km for s in mine), measure))
            )
        points.append(Point(at=str(year), values=values))
    undated = sum(1 for s in sections if s.first is None)
    text = (
        f"Sections added per map that first shows them, by {what}, counted by code from "
        f"the {len(sections)} in the network, over {len(years)} maps"
        + (
            f": the largest group is {kept[0].label} with {_sections(kept[0].count)}"
            if kept
            else ""
        )
        + (f"; {_sections(sum(g.count for g in unknown))} have no known {what}" if unknown else "")
        + "."
        + (f" {_sections(undated)} no map shows are left out." if undated else "")
        + " Lengths are as drawn."
        + _cut(cut)
    )
    fact = WorkedOut(handle=handle(), what="count", text=text, values={"maps": str(len(years))})
    widget = WidgetSpec(
        id=_id("over", what, measure, [(g.label, g.ids) for g in groups]),
        tool="count",
        title=f"{_title(measure)} added per edition, by {what}",
        meta=SwitchMeta(kind="switch", options=["Chart", "Table"], chosen="Chart"),
        blocks=[
            AreaBlock(
                kind="area",
                unit=_unit(measure),
                series=[Series(key=k, label=label, colour=colour) for k, label, _, colour in bands],
                points=points,
            )
        ],
        source=_rules(
            measure, f"{len(years)} edition{'' if len(years) == 1 else 's'}", source="From store"
        ),
        undo=False,
        actions=[],
        # A band by its label, and an edition by its year: a click on a point selects
        # the sections that map first shows.
        sets={label: [s.id for g in members for s in g.sections] for _, label, members, _ in bands}
        | {str(year): [s.id for s in sections if s.first == year] for year in years},
    )
    return Counted(fact, widget)


def gaps_table(found: list[Found], rule: str, cut: bool) -> WidgetSpec:
    """Sections a rule found that lack a fact, as a table with Select (R16). The rule is
    the found set's, in code's words."""
    shown = found[:GAP_ROWS]
    return WidgetSpec(
        id=_id("gaps", rule, [s.id for s in found]),
        tool="store",
        title=f"Sections {rule}",
        meta=CountMeta(kind="count", text=_sections(len(found))),
        blocks=[
            TableBlock(
                kind="table",
                columns=["Section", "First shown", "Km as drawn"],
                rows=[
                    [s.name, str(s.first) if s.first is not None else None, f"{s.km:,.0f}"]
                    for s in shown
                ],
                total=len(found) if len(found) > len(shown) else None,
            )
        ],
        source="From store · " + ("cut off, there may be more" if cut else "every section listed"),
        undo=False,
        actions=[WidgetAction(id="select", label=f"Select {len(found)}")] if found else [],
        sets={"select": [s.id for s in found]} if found else {},
    )


# How many sections a table of a found set lists; the rest are counted, and Show all
# opens them in Studio's table (Figma `122:140`, as its TableBlock shows at most eight).
FOUND_ROWS = 8


def _diameter(section: Found) -> str | None:
    """The size the section's row shows now; several sizes held at once are joined."""
    return "; ".join(sorted(section.diameters)) or None


def _found_title(rule: str, where: list[tuple[str, str, str | None]]) -> str:
    """ "Owned by <owner>" for the one rule a person asks most (Figma `122:140`); any other
    rule as the found set says it."""
    if len(where) == 1 and where[0][:2] == ("owner", "is") and where[0][2]:
        return f"Owned by {where[0][2]}"
    return f"Sections {rule}"


def sections_table(
    found: list[Found],
    rule: str,
    where: list[tuple[str, str, str | None]],
    cut: bool,
) -> WidgetSpec:
    """Sections a rule on a fact's value found ("owned by X"), as a table with Select and
    Show all (Figma `122:140`). `where` is each rule as (attribute, comparison, value).
    Values as each row shows them now; length as drawn."""
    shown = found[:FOUND_ROWS]
    total = len(found)
    read_on_pipeline = [a for a, _, _ in where if a in facts.FROM_PIPELINE]
    rule_words = (
        f"{read_on_pipeline[0]} its own or its pipeline's"
        if read_on_pipeline
        else "as each row shows it"
    )
    more = total > len(shown)
    return WidgetSpec(
        id=_id("found", rule, [s.id for s in found]),
        tool="store",
        title=_found_title(rule, where),
        meta=CountMeta(
            kind="count", text=f"{len(shown)} of {total:,}" if more else _sections(total)
        ),
        blocks=[
            TableBlock(
                kind="table",
                columns=["Section", "Diameter", "Length"],
                rows=[[s.name, _diameter(s), f"{s.km:,.0f} km"] for s in shown],
                total=total if more else None,
            )
        ],
        source="From store · " + ("cut off, there may be more" if cut else rule_words),
        undo=False,
        actions=[
            WidgetAction(id="select", label=f"Select {total:,}"),
            *([WidgetAction(id="all", label=f"Show all {total:,}")] if more else []),
        ],
        sets={"select": [s.id for s in found], **({"all": [s.id for s in found]} if more else {})},
    )
