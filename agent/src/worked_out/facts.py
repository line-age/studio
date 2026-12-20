"""What a section's row holds now, from its accepted claims: Studio's rules, in Python.

A port of `frontend/src/data/facts.ts` (`periodOf`, `latest`, `contradiction`,
`shownValue`), so a rule the Agent runs ("owner is X") reads the same value the row on
the screen shows. `contract/fact-cases.json` holds cases both sides are tested on; change
both together.
"""

import math
import re
from dataclasses import dataclass

from src.clients.value_rules import RULES, fixed_for_life, in_base_unit
from src.json_types import Json

_YEAR = re.compile(r"^(\d{4})(?:-\d{2}(?:-\d{2})?)?$")
_SIZE_WORDS = re.compile(r"^(\d+(?:\.\d+)?)(?:\s+(\S+))?$")
# What a section with none of its own reads from its pipeline (Studio's FROM_PIPELINE_KEYS).
FROM_PIPELINE = ("name", "owner", "operator")


@dataclass(frozen=True)
class Stated:
    """One accepted claim as a row reads it: its value in words, and its period."""

    value: str
    valid: str | None = None
    num: float | None = None
    unit: str | None = None
    # A status cited to a map that shows the line: it says the line was drawn by then,
    # never that it was in operation.
    map_only: bool = False


def _year(part: str) -> int | None:
    match = _YEAR.match(part.strip())
    return int(match.group(1)) if match else None


def period_of(valid: str | None) -> tuple[float, float] | None:
    """The years an EDTF period covers, an open end as infinity; None when it says none."""
    if not valid:
        return None
    parts = valid.split("/")
    if len(parts) == 1:
        year = _year(parts[0])
        return None if year is None else (year, year)
    if len(parts) != 2:
        return None

    def is_open(part: str) -> bool:
        return part in ("", "..")

    start_text, end_text = parts
    if is_open(start_text) and is_open(end_text):
        return None
    start = -math.inf if is_open(start_text) else _year(start_text)
    end = math.inf if is_open(end_text) else _year(end_text)
    if start is None or end is None or start > end:
        return None
    return (start, end)


def latest(claims: list[Stated]) -> list[Stated]:
    """Newest in force first: the later end, then the later start; one with no period
    after those with one; otherwise the order given (store's: written last first)."""

    def rank(item: tuple[int, Stated]) -> tuple[int, float, float, int]:
        index, claim = item
        period = period_of(claim.valid)
        if period is None:
            return (1, 0.0, 0.0, index)
        return (0, -period[1], -period[0], index)

    return [claim for _, claim in sorted(enumerate(claims), key=rank)]


def several(key: str) -> bool:
    """Whether a fact may hold several values at once (an owner)."""
    return (RULES.get(key) or {}).get("cardinality") == "many"


def _overlap(a: tuple[float, float], b: tuple[float, float]) -> bool:
    start, end = max(a[0], b[0]), min(a[1], b[1])
    return start < end or (start == end and (a[0] == a[1] or b[0] == b[1]))


def _size(key: str, claim: Stated) -> float | None:
    """A quantity's size in its base unit: from its number and unit, or else from its
    words ("12 in"); None when it has no unit store converts."""
    if claim.num is not None:
        return in_base_unit(key, claim.num, claim.unit)
    words = _SIZE_WORDS.match(claim.value.strip())
    return in_base_unit(key, float(words.group(1)), words.group(2)) if words else None


def disagree(key: str, claims: list[Stated]) -> bool:
    """Two claims of a one-at-a-time fact with different values whose years overlap,
    or that do not both say when. A fact fixed for a section's life (`fixed_for_life`) is store's
    rule instead: any two different sizes disagree whatever their years, compared in the
    base unit; a size with no unit is never compared."""
    if several(key):
        return False
    if fixed_for_life(key):
        sizes = {size for c in claims if (size := _size(key, c)) is not None}
        return len(sizes) > 1
    ordered = latest(claims)
    for i, a in enumerate(ordered):
        for b in ordered[i + 1 :]:
            if a.value == b.value:
                continue
            pa, pb = period_of(a.valid), period_of(b.valid)
            if pa is None or pb is None or _overlap(pa, pb):
                return True
    return False


def holding(key: str, claims: list[Stated]) -> list[Stated]:
    """What holds now: the latest claim, or every one of a fact that may hold several."""
    ordered = latest(claims)
    return ordered if several(key) else ordered[:1]


def stated(key: str, claim: Json) -> Stated | None:
    """One accepted claim from store (a list row's or a feature's), or None when it has
    no value in words."""
    num, text = claim.get("value_num"), claim.get("value_text")
    if num is not None:
        value = " ".join(p for p in (f"{num:g}", claim.get("value_unit")) if p)
    elif text:
        value = text
    else:
        return None
    return Stated(
        value=value,
        valid=claim.get("valid_edtf"),
        num=num,
        unit=claim.get("value_unit"),
        map_only=key == "status" and text == "operational" and bool(claim.get("shown_as_of")),
    )


def of_section(key: str, accepted: list[Json], line: list[Json] | None = None) -> list[Stated]:
    """The claims behind a section's row for `key`: its own first, then those it has
    through a confirmed link; with none, its pipeline's for a fact it reads from there."""
    own = [c for c in accepted if not c.get("inherited_from")]
    passed = [c for c in accepted if c.get("inherited_from")]
    shown = [s for c in (*own, *passed) if (s := stated(key, c)) is not None]
    if shown or key not in FROM_PIPELINE:
        return shown
    return [s for c in line or [] if (s := stated(key, c)) is not None]


UNDER_CONSTRUCTION = "under_construction"
OPERATIONAL = "operational"


def _year_from(period: tuple[float, float]) -> float:
    """The year a period says, from its start; an open start gives its end ("by")."""
    return period[0] if math.isfinite(period[0]) else period[1]


def build_date(claims: list[Stated]) -> tuple[str, list[Stated]] | None:
    """A section's Build date from its accepted status claims, as Studio's `buildDateOf`
    reads it: under construction in a year and in operation from a later one read "1939
    to 1940"; under construction alone "Under construction in 1939"; in operation alone
    "In service by 1940". Only those two words count, never a status cited only to a map,
    and never one with no period. With several, the latest construction and the earliest
    operation are read. None when none fills it; else the words and the claims read."""
    usable = [c for c in claims if not c.map_only and c.valid]
    building = next(iter(latest([c for c in usable if c.value == UNDER_CONSTRUCTION])), None)

    def earliest(claim: Stated) -> tuple[int, float]:
        period = period_of(claim.valid)
        return (0, _year_from(period)) if period else (1, 0.0)

    running = min((c for c in usable if c.value == OPERATIONAL), key=earliest, default=None)

    def at(claim: Stated) -> int | None:
        period = period_of(claim.valid)
        return None if period is None else int(_year_from(period))

    if building and running:
        start, end = at(building), at(running)
        if start is not None and end is not None and start < end:
            return f"{start} to {end}", [building, running]
    if running:
        year = at(running)
        words = f"In service by {year}" if year is not None else f"In service, {running.valid}"
        return words, [running]
    if building:
        year = at(building)
        words = (
            f"Under construction in {year}"
            if year is not None
            else f"Under construction, {building.valid}"
        )
        return words, [building]
    return None
