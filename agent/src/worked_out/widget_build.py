"""Widgets drawn by code from data, whatever the data and whatever the drawing (plan
2026-12-15-001): sections and pipelines into groups (by a fact as each row shows it now,
by the map that first shows them, by how far a fact is known), and the blocks drawn from
those groups or rows (bars, a donut, an area over editions, a table), put together as one
`WidgetSpec`. Every number, row and value is code's, from the data; the model never
writes one. Unknown is always its own group, said as the word, and drawn last."""

import hashlib
import json
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from typing import Literal, Protocol

from src.answer.widgets import (
    AreaBlock,
    Bar,
    BarsBlock,
    Block,
    CountMeta,
    DonutBlock,
    DonutPart,
    Point,
    Series,
    SeriesColour,
    SwitchMeta,
    TableBlock,
    ToolKey,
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
# Bars stand upright when every group's name is this short and they all fit
# unfolded; otherwise they lie down (Figma `118:7`).
UPRIGHT_NAME = 6
MOST_BARS = 7
# The Unknown group's label, as the chart's bar reads it.
UNKNOWN = "Unknown"


def widget_id(*parts: object) -> str:
    """A widget's id, from what it shows: the same count read twice is the same widget,
    and a test that runs it twice sees the same answer."""
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:16]


class Item(Protocol):
    """What a group holds: a section, or a pipeline with the sections it selects."""

    @property
    def id(self) -> str: ...
    @property
    def km(self) -> float: ...
    @property
    def first(self) -> int | None: ...
    @property
    def selects(self) -> list[str]: ...


@dataclass
class Group:
    """One group: its value (None is Unknown) and the sections (or pipelines) in it."""

    label: str | None
    sections: list[Item] = field(default_factory=lambda: list[Item]())

    @property
    def ids(self) -> list[str]:
        """The sections a click on the group selects."""
        return list(dict.fromkeys(i for s in self.sections for i in s.selects))

    @property
    def count(self) -> int:
        return len(self.sections)

    @property
    def km(self) -> float:
        return sum(s.km for s in self.sections)

    def amount(self, measure: Measure) -> float:
        return float(self.count) if measure == "sections" else round(length(self.km, measure))

    def said(self, measure: Measure = "km") -> str:
        return (
            f"{self.label or UNKNOWN} {sections_said(self.count)} ({long_said(self.km, measure)})"
        )


def length(km: float, measure: Measure) -> float:
    """A length as drawn in the measure asked for: miles from km by code, never the model."""
    return km / KM_PER_MILE if measure == "mi" else km


def long_said(km: float, measure: Measure) -> str:
    """A length said in words: "12 km", or "7 mi" when miles were asked for."""
    unit = "mi" if measure == "mi" else "km"
    return f"{round(length(km, measure)):,} {unit}"


def unit_of(measure: Measure) -> str:
    return "sections" if measure == "sections" else "mi" if measure == "mi" else "km"


def measure_title(measure: Measure) -> str:
    return {"sections": "Sections", "km": "Km", "mi": "Miles"}[measure]


def sections_said(n: int) -> str:
    return f"{n} section{'' if n == 1 else 's'}"


# Groups --------------------------------------------------------------------------------


def ordered(groups: dict[str | None, Group], measure: Measure) -> list[Group]:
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
    return ordered(groups, measure)


# Blocks --------------------------------------------------------------------------------


def upright(groups: list[Group]) -> bool:
    """Every known group's name fits under an upright bar, and no group folds."""
    return len(groups) <= MOST_BARS and all(
        len(g.label) <= UPRIGHT_NAME for g in groups if g.label is not None
    )


def bars(
    groups: list[Group],
    measure: Measure,
    direction: Literal["across", "up"],
    label: Callable[[Group], str | None] = lambda g: g.label,
) -> BarsBlock:
    """A bar per group, in the groups' order; None is the Unknown bar."""
    return BarsBlock(
        kind="bars",
        direction=direction,
        unit=unit_of(measure),
        rows=[Bar(label=label(g), value=g.amount(measure)) for g in groups],
    )


def donut(
    groups: list[Group],
    measure: Measure,
    whole: str,
    label: Callable[[Group], str],
    state: Callable[[Group], PartState],
) -> DonutBlock:
    """Parts of one whole, a part per group (two to four: Figma `118:241`)."""
    return DonutBlock(
        kind="donut",
        total=whole,
        parts=[DonutPart(label=label(g), value=g.amount(measure), state=state(g)) for g in groups],
    )


@dataclass
class Band:
    """One series of an area: its key, its label, the groups in it and its colour."""

    key: str
    label: str
    groups: list[Group]
    colour: SeriesColour

    @property
    def ids(self) -> list[str]:
        return [i for g in self.groups for i in g.ids]


def area(
    sections: Sequence[Item], bands: list[Band], measure: Measure
) -> tuple[AreaBlock, list[int]]:
    """Each band's sections per map that first shows them, oldest first, and the years."""
    years = sorted({s.first for s in sections if s.first is not None})
    points: list[Point] = []
    for year in years:
        values: dict[str, float] = {}
        for band in bands:
            mine = [s for g in band.groups for s in g.sections if s.first == year]
            values[band.key] = (
                float(len(mine))
                if measure == "sections"
                else round(length(sum(s.km for s in mine), measure))
            )
        points.append(Point(at=str(year), values=values))
    block = AreaBlock(
        kind="area",
        unit=unit_of(measure),
        series=[Series(key=b.key, label=b.label, colour=b.colour) for b in bands],
        points=points,
    )
    return block, years


def table(columns: list[str], rows: list[list[str | None]], total: int) -> TableBlock:
    """Rows under their columns, the first naming the row; `total` is how many rows there
    are in all, said only when more than are sent."""
    return TableBlock(
        kind="table",
        columns=columns,
        rows=rows,
        total=total if total > len(rows) else None,
    )


# The widget ----------------------------------------------------------------------------


def select(group: Group | None) -> tuple[list[WidgetAction], dict[str, list[str]]]:
    """The foot's one action, Select n, on one group's sections; none for no group."""
    if group is None or not group.count:
        return [], {}
    ids = group.ids
    return [WidgetAction(id="select", label=f"Select {len(ids):,}")], {"select": ids}


CHART_OR_TABLE = SwitchMeta(kind="switch", options=["Chart", "Table"], chosen="Chart")


def count_meta(text: str) -> CountMeta:
    """The count in the widget's head: "12 sections", "8 of 214"."""
    return CountMeta(kind="count", text=text)


def widget(
    id: str,
    tool: ToolKey,
    title: str,
    blocks: Sequence[Block],
    source: str,
    actions: list[WidgetAction],
    sets: dict[str, list[str]],
    meta: CountMeta | SwitchMeta | None = None,
) -> WidgetSpec:
    """One widget, with nothing for Undo: drawing it changes nothing on the screen."""
    return WidgetSpec(
        id=id,
        tool=tool,
        title=title,
        meta=meta,
        blocks=list(blocks),
        source=source,
        undo=False,
        actions=actions,
        sets=sets,
    )
