"""A found set as a table (R16): the sections lacking a fact, or those found by a fact's
value, each with Select and Show all. Drawn by code (`widget_build.py`) from the same
sections find_sections' sentence counts. Any other drawing of a set is `show`'s
(`widget_design.py`)."""

from src.answer.widgets import WidgetAction, WidgetSpec
from src.json_types import Json
from src.worked_out import facts
from src.worked_out import widget_build as draw
from src.worked_out.network import Found, claims_of
from src.worked_out.widget_build import UNKNOWN

# How many sections a table of gaps lists; the rest are counted.
GAP_ROWS = 10


def _select_all(found: list[Found]) -> tuple[list[WidgetAction], dict[str, list[str]]]:
    if not found:
        return [], {}
    return [WidgetAction(id="select", label=f"Select {len(found):,}")], {
        "select": [s.id for s in found]
    }


def gaps_table(found: list[Found], rule: str, cut: bool) -> WidgetSpec:
    """Sections a rule found that lack a fact, as a table with Select (R16). The rule is
    the found set's, in code's words."""
    shown = found[:GAP_ROWS]
    actions, sets = _select_all(found)
    return draw.widget(
        id=draw.widget_id("gaps", rule, [s.id for s in found]),
        tool="store",
        title=f"Sections {rule}",
        meta=draw.count_meta(draw.sections_said(len(found))),
        blocks=[
            draw.table(
                ["Section", "First shown", "Km as drawn"],
                [
                    [s.name, str(s.first) if s.first is not None else None, f"{s.km:,.0f}"]
                    for s in shown
                ],
                len(found),
            )
        ],
        source="From store · " + ("cut off, there may be more" if cut else "every section listed"),
        actions=actions,
        sets=sets,
    )


# How many sections a table of a found set lists; the rest are counted, and Show all
# opens them in Studio's table (Figma `122:140`, as its TableBlock shows at most eight).
FOUND_ROWS = 8


def proposals_table(
    rows: list[Json], sections: dict[str, list[str]], total: int, part: str | None = None
) -> WidgetSpec:
    every = list(dict.fromkeys(i for ids in sections.values() for i in ids))
    return draw.widget(
        id=draw.widget_id("proposals", [r["claim_id"] for r in rows], total),
        tool="store",
        title="Waiting for review",
        meta=draw.count_meta(f"{total:,} proposed value{'' if total == 1 else 's'}"),
        blocks=[
            draw.table(
                ["Section", "Fact", "Now", "Proposed"],
                [
                    [
                        r["section"],
                        r["fact"].replace("_", " ").capitalize(),
                        None if r["now"] == UNKNOWN else r["now"],
                        r["proposed"],
                    ]
                    for r in rows[:FOUND_ROWS]
                ],
                total,
            )
        ],
        source=f"From store · {part or 'oldest first'}",
        actions=[WidgetAction(id="select", label=f"Select {len(every):,}")],
        sets={"select": every, **sections},
    )


def _shown(section: Found, key: str, lines: dict[str, dict[str, list[Json]]]) -> str | None:
    held = facts.holding(key, claims_of(section, key, lines))
    return "; ".join(sorted({h.value for h in held if h.value})) or None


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
    lines: dict[str, dict[str, list[Json]]] | None = None,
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
    asked = list(dict.fromkeys(a for a, _, _ in where))
    return draw.widget(
        id=draw.widget_id("found", rule, [s.id for s in found]),
        tool="store",
        title=_found_title(rule, where),
        meta=draw.count_meta(f"{len(shown)} of {total:,}" if more else draw.sections_said(total)),
        blocks=[
            draw.table(
                ["Section", *(a.replace("_", " ").capitalize() for a in asked), "Length"],
                [
                    [s.name, *(_shown(s, a, lines or {}) for a in asked), f"{s.km:,.0f} km"]
                    for s in shown
                ],
                total,
            )
        ],
        source="From store · " + ("cut off, there may be more" if cut else rule_words),
        actions=[
            WidgetAction(id="select", label=f"Select {total:,}"),
            *([WidgetAction(id="all", label=f"Show all {total:,}")] if more else []),
        ],
        sets={"select": [s.id for s in found], **({"all": [s.id for s in found]} if more else {})},
    )
