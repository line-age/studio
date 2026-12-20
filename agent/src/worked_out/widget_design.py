"""A widget the model designs and code fills (plan 2026-12-15-001): the model says what
to show (which set, as what, grouped how, which columns), and code works out every
number, row and value from the set, as each row shows it now. A design the set cannot
fill comes back as one fixed line, and nothing is drawn. Unknown stays the word."""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal

from src.answer.widgets import (
    AreaBlock,
    Block,
    FactRow,
    FactsBlock,
    FactsSummary,
    SeriesColour,
    ToolKey,
    WidgetAction,
    WidgetSpec,
)
from src.clients.store_client import objects_in
from src.json_types import Json
from src.worked_out import fact_history, facts, states
from src.worked_out import widget_build as draw
from src.worked_out.network import Found, claims_of
from src.worked_out.widget_build import UNKNOWN, Band, Group, Measure, PartState

As = Literal["bars", "donut", "area", "table", "facts", "timeline", "legend"]
AS: tuple[As, ...] = ("bars", "donut", "area", "table", "facts", "timeline", "legend")
# Groups that are not a fact's values.
EDITION, STATE, PIPELINE, KNOWN = "edition", "state", "pipeline", "known:"
# How many rows a table sends when the model gives no `top` (Figma `122:140` shows
# eight); the rest are counted, and Show all opens them in Studio's table.
ROWS = 8
# Figma's limits, kept (plan KTD4): a table's columns, the first naming the row
# (`122:140`); a donut's parts (`118:241`); an area's bands.
COLUMNS = 4
DONUT_PARTS = (2, 4)
BANDS = 3
# What a widget of the whole network is read from, and its rules, said short in the foot
# (Figma `118:3`); the sentence says the rest.
NETWORK_ABOUT = "the sections in the network"
SOURCE = "From store · every section"
LENGTH_RULE = {"km": "km as drawn", "mi": "miles as drawn"}
EDITION_RULE = "first shown in"
# The group that gathers what `top` leaves out.
OTHERS = "Others"
# The sections a group by pipeline finds in none.
NO_PIPELINE = "In no pipeline"
# Labels code gives its own groups: a value that reads the same is quoted.
RESERVED = frozenset({UNKNOWN, OTHERS, NO_PIPELINE})
# The tile's icon, by the first block: a chart is a count, a table or facts read store,
# a timeline is a history. Never a key of its own.
TOOL_OF: dict[As, ToolKey] = {
    "bars": "count",
    "donut": "count",
    "area": "count",
    "table": "store",
    "facts": "store",
    "timeline": "history",
    "legend": "store",
}
# How a fact's state reads on a donut's part and in its sets.
KNOWN_WORDS = {"cited": "Cited", "proposed": "Only proposed", None: UNKNOWN}
KNOWN_STATE: dict[str | None, PartState] = {
    "cited": "cited",
    "proposed": "proposed",
    None: "unknown",
}


@dataclass
class Row:
    """One thing a widget shows: a section, or a pipeline with the sections it selects.
    `values` is what its row shows now for a fact; `known` whether that is cited, only
    proposed or Unknown (None)."""

    id: str
    name: str
    km: float
    first: int | None
    selects: list[str]
    values: Callable[[str], list[str]]
    known: Callable[[str], str | None]
    states: list[str] = field(default_factory=lambda: list[str]())
    pipeline: str | None = None


def section_rows(
    sections: list[Found],
    lines: dict[str, dict[str, list[Json]]],
    line_names: dict[str, str],
) -> list[Row]:
    """Each section as its row shows it now; its pipeline's name, owner and operator
    where it has none of its own."""

    def row(s: Found) -> Row:
        def values(key: str) -> list[str]:
            return draw.values_of(s, key, lines)

        def known(key: str) -> str | None:
            if claims_of(s, key, lines):
                return "cited"
            return "proposed" if s.candidates.get(key, 0) > 0 else None

        return Row(
            id=s.id,
            name=s.name,
            km=s.km,
            first=s.first,
            selects=[s.id],
            values=values,
            known=known,
            states=states.states_of(s.lines),
            pipeline=line_names.get(s.line_id or ""),
        )

    return [row(s) for s in sections]


def pipeline_rows(features: list[Json], name_of: Callable[[Json], str]) -> list[Row]:
    """Each pipeline as its own claims say now; it selects its decided sections."""

    def row(feature: Json) -> Row:
        claims = objects_in(feature, "claims")

        def values(key: str) -> list[str]:
            accepted = [
                s
                for c in claims
                if c.get("attribute_key") == key and c.get("status") == "accepted"
                if (s := facts.stated(key, c)) is not None
            ]
            return list(dict.fromkeys(s.value for s in facts.holding(key, accepted)))

        def known(key: str) -> str | None:
            mine = [c for c in claims if c.get("attribute_key") == key]
            if any(c.get("status") == "accepted" for c in mine):
                return "cited"
            return "proposed" if any(c.get("status") == "candidate" for c in mine) else None

        members = [
            link["from_feature_id"]
            for link in objects_in(feature, "links")
            if link.get("relation") == "part_of"
            and link.get("status") == "confirmed"
            and link.get("to_feature_id") == feature["id"]
        ]
        return Row(feature["id"], name_of(feature), 0.0, None, members, values, known)

    return [row(f) for f in features]


@dataclass
class Design:
    """What the model asked to be drawn."""

    show: list[As]
    group_by: str | None = None
    measure: Measure = "sections"
    columns: list[str] = field(default_factory=lambda: list[str]())
    title: str | None = None
    top: int | None = None
    sort: Literal["size", "name"] = "size"


@dataclass
class Drawn:
    """A widget, the sentence the model reads about it, and code's own title for it,
    put in where the model's does not pass the prose check."""

    widget: WidgetSpec
    said: str
    title: str


def _word(key: str) -> str:
    return {EDITION: "first shown", STATE: "state", PIPELINE: "pipeline"}.get(
        key, key.removeprefix(KNOWN).replace("_", " ")
    )


def _group_word(key: str) -> str:
    """What the groups are, lowercase, for the table heading Studio makes of a chart."""
    return f"how far the {_word(key)} is known" if key.startswith(KNOWN) else _word(key)


def _grouped(noun: str, key: str) -> str:
    """A chart's title by its grouping: "Sections by owner", "How far the owner is known"."""
    if key.startswith(KNOWN):
        return f"How far the {_word(key)} is known"
    return f"{noun} by {_word(key)}"


def _column(key: str) -> str:
    return {
        EDITION: "First shown",
        "length": "Length",
        "sections": "Sections",
    }.get(key, _word(key).capitalize())


def _group(rows: list[Row], key: str, measure: Measure, sort: str) -> list[Group]:
    """One group per value; a row with several values is in each, one with none is in
    Unknown, last. Editions oldest first; otherwise largest first, or by name."""
    groups: dict[str | None, Group] = {}

    def add(label: str | None, row: Row) -> None:
        # A value that reads as one of code's own groups is quoted, so the Unknown
        # group, Others and In no pipeline each stay one group with one key in `sets`.
        if label in RESERVED and not (key == PIPELINE and label == NO_PIPELINE):
            label = f'"{label}"'
        groups.setdefault(label, Group(label)).sections.append(row)

    for row in rows:
        if key.startswith(KNOWN):
            add(row.known(key.removeprefix(KNOWN)), row)
        elif key == EDITION:
            add(str(row.first) if row.first is not None else None, row)
        elif key == STATE:
            for state in row.states or [None]:
                add(state, row)
        elif key == PIPELINE:
            add(row.pipeline or NO_PIPELINE, row)
        else:
            for value in row.values(key) or [None]:
                add(value, row)
    if key.startswith(KNOWN):
        return [groups[k] for k in ("cited", "proposed", None) if k in groups]
    if key == EDITION or sort == "name":
        known = sorted((g for k, g in groups.items() if k is not None), key=lambda g: g.label or "")
        return known + ([groups[None]] if None in groups else [])
    return draw.ordered(groups, measure)


def _top(groups: list[Group], top: int | None, key: str) -> list[Group]:
    """The `top` largest known groups, the rest as Others, and Unknown last. How far a
    fact is known (cited, only proposed, Unknown) is never folded: it is the whole."""
    known = [g for g in groups if g.label is not None]
    if top is None or len(known) <= top or key.startswith(KNOWN):
        return groups
    rest = Group(OTHERS, [s for g in known[top:] for s in g.sections])
    return [*known[:top], rest, *[g for g in groups if g.label is None]]


def _label(key: str) -> Callable[[Group], str]:
    if key.startswith(KNOWN):
        return lambda g: KNOWN_WORDS[g.label]
    return lambda g: g.label or UNKNOWN


def _said(groups: list[Group], key: str, measure: Measure, unit: str, counted: bool = False) -> str:
    """Each group as the widget shows it: its length when measured in km or miles (and
    its count too where a table shows both), else its count. Eight at most."""
    label = _label(key)

    def one(g: Group) -> str:
        count = f"{g.count} {unit if g.count != 1 else unit.rstrip('s')}"
        if measure == "sections":
            return f"{label(g)} {count}"
        length = draw.long_said(g.km, measure)
        return f"{label(g)} {count} ({length})" if counted else f"{label(g)} {length}"

    parts = [one(g) for g in groups[:8]]
    more = f"; and {len(groups) - 8} more groups" if len(groups) > 8 else ""
    return "; ".join(parts) + more


def draw_design(
    rows: list[Row],
    kind: Literal["sections", "pipelines"],
    about: str,
    design: Design,
    attributes: list[str],
    features: list[Json],
    cut: bool = False,
) -> Drawn | str:
    """The widget the design asks for, filled by code from `rows`; or the one line that
    says why the set cannot fill it. `attributes` are the facts this network's rows can
    hold; `features` the set as store gave it (a timeline reads its claims)."""
    unit = "sections" if kind == "sections" else "pipelines"
    if not 1 <= len(design.show) <= 2:
        return "show is one or two of: " + ", ".join(AS) + "."
    if len(set(design.show)) != len(design.show):
        return "Two blocks in one widget are two different kinds: give one."
    if "legend" in design.show:
        return "A legend says what the map's colours mean: colour the map in words instead."
    if kind == "pipelines" and design.measure != "sections":
        return "A pipeline has no length of its own here: measure its sections."
    if design.top is not None and design.top < 1:
        return "top is 1 or more."
    key = design.group_by
    groupable = [*attributes, EDITION, STATE, PIPELINE, *(f"{KNOWN}{a}" for a in attributes)]
    if kind == "pipelines":
        groupable = [*attributes, *(f"{KNOWN}{a}" for a in attributes)]
    if key is not None and key not in groupable:
        return f"group_by is one of {', '.join(groupable)}."
    if not rows:
        return f"There is nothing to draw: {about} are none."
    blocks: list[Block] = []
    said: list[str] = []
    titles: list[str] = []
    sets: dict[str, list[str]] = {}
    for kind_of in design.show:
        made = _block(kind_of, rows, kind, about, design, attributes, features, unit)
        if isinstance(made, str):
            return made
        block, words, title, chosen = made
        blocks.append(block)
        said.append(words)
        titles.append(title)
        sets |= chosen
    actions, chosen = _foot(rows, design)
    every = list(dict.fromkeys(i for r in rows for i in r.selects))
    title = titles[0]
    whole = about == NETWORK_ABOUT
    sentence = f"Drawn by code from {about}, {_counted(len(rows), unit)}: " + " ".join(said)
    if cut:
        sentence += " The list of sections was cut off, so there may be more."
    spec = draw.widget(
        id=draw.widget_id("show", about, design.show, key, design.measure, design.columns, every),
        tool=TOOL_OF[design.show[0]],
        title=design.title or title,
        # A chart alone can be read as its table too (Figma `118:3`).
        meta=draw.CHART_OR_TABLE
        if design.show == ["bars"]
        else draw.count_meta(f"{len(rows):,} {unit if len(rows) != 1 else unit.rstrip('s')}"),
        blocks=blocks,
        source=_source(
            design, whole, cut, len(blocks[0].points) if isinstance(blocks[0], AreaBlock) else None
        ),
        actions=actions,
        sets=sets | chosen,
    )
    return Drawn(spec, sentence, title)


def _counted(n: int, unit: str) -> str:
    return f"{n:,} {unit if n != 1 else unit.rstrip('s')}"


def _foot(rows: list[Row], design: Design) -> tuple[list[WidgetAction], dict[str, list[str]]]:
    """The foot's one Select (Figma `118:3`): the largest known group of a chart, Unknown
    only when nothing is known; how far a fact is known, its Unknown ones; every row of
    a table of rows or of facts; none under an area, whose editions each select."""
    key = design.group_by
    if design.show[0] == "area":
        return [], {}
    if key is None:
        return draw.select(Group(None, list[draw.Item](rows)))
    groups = _top(_group(rows, key, design.measure, design.sort), design.top, key)
    if key.startswith(KNOWN):
        return draw.select(next((g for g in groups if g.label is None), None))
    known = [g for g in groups if g.label is not None and g.label != OTHERS]
    return draw.select(max(known, key=lambda g: g.count) if known else groups[0])


def _source(design: Design, whole: bool, cut: bool, editions: int | None) -> str:
    """What the widget is read from and its rules, said short (Figma `118:3`)."""
    rules = [SOURCE if whole else "From store"]
    if editions is not None:
        rules.append(f"{editions} edition{'' if editions == 1 else 's'}")
    elif design.group_by == EDITION:
        rules.append(EDITION_RULE)
    if cut:
        rules.append("cut off, there may be more")
    if design.measure != "sections":
        rules.append(LENGTH_RULE[design.measure])
    return " · ".join(rules)


def _block(
    kind_of: As,
    rows: list[Row],
    kind: Literal["sections", "pipelines"],
    about: str,
    design: Design,
    attributes: list[str],
    features: list[Json],
    unit: str,
) -> tuple[Block, str, str, dict[str, list[str]]] | str:
    key, measure = design.group_by, design.measure
    noun = "Sections" if measure == "sections" and kind == "sections" else "Pipelines"
    if kind == "sections" and measure != "sections":
        noun = draw.measure_title(measure)
    if kind_of in ("bars", "donut", "area") and key is None:
        return f"{kind_of} needs group_by: what the {unit} are grouped by."
    if kind_of in ("facts", "timeline") and len(rows) != 1:
        return f"{kind_of} is for one thing; {about} are {len(rows)}: that is a table."
    if kind_of == "bars" and key is not None:
        groups = _top(_group(rows, key, measure, design.sort), design.top, key)
        label = _label(key)
        upright = key == EDITION or draw.upright(groups)
        block = draw.bars(
            groups, measure, "up" if upright else "across", lambda g: g.label and label(g)
        )
        if kind == "pipelines":
            block.unit = unit
        block.group = _group_word(key)
        title = _grouped(noun, key)
        return (
            block,
            _said(groups, key, measure, unit) + ".",
            title,
            {label(g): g.ids for g in groups},
        )
    if kind_of == "donut" and key is not None:
        groups = _top(_group(rows, key, measure, design.sort), design.top, key)
        low, high = DONUT_PARTS
        if not low <= len(groups) <= high:
            return (
                f"A donut has {low} to {high} parts; {_word(key)} makes {len(groups)}: "
                "that is bars, or give top."
            )
        label = _label(key)

        def state(g: Group) -> PartState:
            if key.startswith(KNOWN):
                return KNOWN_STATE[g.label]
            return "unknown" if g.label is None else "other"

        whole = (
            f"{len(rows):,} {unit}"
            if measure == "sections"
            else draw.long_said(sum(r.km for r in rows), measure)
        )
        block = draw.donut(groups, measure, whole, label, state)
        block.unit = unit if measure == "sections" else draw.unit_of(measure)
        block.group = _group_word(key)
        title = _grouped(noun, key)
        return (
            block,
            _said(groups, key, measure, unit) + ".",
            title,
            {label(g): g.ids for g in groups},
        )
    if kind_of == "area" and key is not None:
        if kind != "sections" or key in (EDITION, STATE, PIPELINE) or key.startswith(KNOWN):
            return "area draws sections over editions, split by a fact: group_by a fact."
        if not any(r.first is not None for r in rows):
            return f"No map shows {about}: there is no edition to draw them over."
        groups = _group(rows, key, measure, "size")
        known = [g for g in groups if g.label is not None]
        unknown = [g for g in groups if g.label is None]
        # At most three bands: the largest values kept, the rest as Others, Unknown.
        room = BANDS - (1 if unknown else 0)
        want = design.top or 1
        if len(known) <= min(want, room):
            kept, others = known, []
        else:
            kept = known[: min(want, room - 1)]
            others = known[len(kept) :]
        palette: list[SeriesColour] = ["chart-1", "chart-2", "chart-3"]
        bands = [
            *(Band(f"kept{n}", g.label or "", [g], palette[n]) for n, g in enumerate(kept)),
            *([Band("others", OTHERS, others, "muted")] if others else []),
            *([Band("unknown", UNKNOWN, unknown, "unknown")] if unknown else []),
        ]
        block, years = draw.area(rows, bands, measure)
        block.point = "edition"
        title = f"{noun} added per edition, by {_word(key)}"
        sets = {b.label: b.ids for b in bands} | {
            str(y): [r.id for r in rows if r.first == y] for y in years
        }
        # Only what the area shows: its editions and its bands, never a band's total.
        said = (
            f"{noun} added on each edition, {years[0]} to {years[-1]}, as bands: "
            + ", ".join(b.label for b in bands)
            + "."
        )
        return block, said, title, sets
    if kind_of == "table":
        return _table(rows, kind, about, design, attributes, unit)
    if kind_of == "facts":
        return _facts(rows[0], kind, attributes)
    # A timeline: who changed one fact of one section read whole.
    if kind != "sections" or not features:
        return "timeline is for one section read with read_feature or read_context."
    if key is None or key not in attributes:
        return f"timeline needs group_by: the fact whose changes are shown, one of {', '.join(attributes)}."
    history = fact_history.fact_history(features, key)
    if history is None:
        waiting = any(
            c.get("attribute_key") == key and c.get("status") == "candidate"
            for f in features
            for c in objects_in(f, "claims")
        )
        if waiting:
            return (
                f"Nobody has set the {_word(key)} of {rows[0].name}; one value waits for "
                "review in Details: say so in words."
            )
        return f"Nobody has set the {_word(key)} of {rows[0].name}: say so in words."
    block = history.blocks[0]
    return (
        block,
        f"Who changed the {_word(key)} of {rows[0].name}, newest first.",
        history.title,
        {},
    )


def _cell(row: Row, column: str, measure: Measure) -> str | None:
    if column == EDITION:
        return str(row.first) if row.first is not None else None
    if column == "length":
        return draw.long_said(row.km, "mi" if measure == "mi" else "km")
    if column == STATE:
        return "; ".join(row.states) or None
    if column == PIPELINE:
        return row.pipeline
    if column == "sections":
        return str(len(row.selects))
    return "; ".join(row.values(column)) or None


def _table(
    rows: list[Row],
    kind: Literal["sections", "pipelines"],
    about: str,
    design: Design,
    attributes: list[str],
    unit: str,
) -> tuple[Block, str, str, dict[str, list[str]]] | str:
    key, measure, top = design.group_by, design.measure, design.top or ROWS
    if key is not None and design.columns:
        return (
            f"A table grouped by {key} has a row per group and its count: no columns. "
            "To list each one with its columns, leave group_by out."
        )
    if key is not None:
        groups = _top(_group(rows, key, measure, design.sort), design.top, key)
        label = _label(key)
        columns = [_word(key).capitalize(), unit.capitalize()]
        if kind == "sections":
            columns.append("Miles" if measure == "mi" else "Km")
        table = draw.table(
            columns,
            [
                [
                    label(g) if g.label is not None or key.startswith(KNOWN) else None,
                    f"{g.count:,}",
                    *([f"{round(draw.length(g.km, measure)):,}"] if kind == "sections" else []),
                ]
                for g in groups
            ],
            len(groups),
        )
        title = _grouped(unit.capitalize(), key)
        return (
            table,
            _said(groups, key, measure, unit, counted=True) + ".",
            title,
            {label(g): g.ids for g in groups},
        )
    allowed = (
        [*attributes, EDITION, "length", STATE, PIPELINE]
        if kind == "sections"
        else [*attributes, "sections"]
    )
    wrong = [c for c in design.columns if c not in allowed]
    if wrong:
        return f"columns are of: {', '.join(allowed)}; not {', '.join(wrong)}."
    columns = design.columns or (
        [EDITION, "length"] if kind == "sections" else ["owner", "sections"]
    )
    if len(columns) > COLUMNS - 1:
        return (
            f"A table has at most {COLUMNS} columns, the first naming the row: give {COLUMNS - 1}."
        )
    shown = rows[:top]
    table = draw.table(
        ["Section" if kind == "sections" else "Pipeline", *(_column(c) for c in columns)],
        [[r.name, *(_cell(r, c, measure) for c in columns)] for r in shown],
        len(rows),
    )
    words = (
        f"A table of {len(shown)} of the {len(rows)} {unit}"
        if len(rows) > len(shown)
        else f"A table of the {len(rows)} {unit}"
    )
    return (
        table,
        words + f", with {', '.join(_word(c) for c in columns)}.",
        about[:1].upper() + about[1:],
        {r.name: r.selects for r in shown},
    )


def _facts(
    row: Row, kind: Literal["sections", "pipelines"], attributes: list[str]
) -> tuple[Block, str, str, dict[str, list[str]]]:
    rows = [
        FactRow(label=_column(key), value="; ".join(row.values(key)) or None) for key in attributes
    ]
    states = [row.known(key) for key in attributes]
    if kind == "sections":
        rows.append(FactRow(label="First shown", value=str(row.first) if row.first else None))
        rows.append(FactRow(label="Length", value=draw.long_said(row.km, "km"), note="as drawn"))
    summary = FactsSummary(
        cited=states.count("cited"),
        proposed=states.count("proposed"),
        unknown=states.count(None),
    )
    block = FactsBlock(kind="facts", rows=rows, summary=summary)
    said = "; ".join(f"{r.label} {r.value or UNKNOWN}" for r in rows)
    return block, f"The facts of {row.name} as its row shows them now: {said}.", row.name, {}
