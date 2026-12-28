"""Whether a passage is about the drawn line. Code's check; no model is asked.

A passage often names its line by its ends: "between A and B", "from A to B". When
the section's drawn line is known, each pair of ends is placed with today's towns
(`src/worked_out/places.py`, the Census gazetteer) and compared with the line. A pair
fits when one of its ends is on the line, or when the drawn line lies between the two
(a section is often a piece of a longer line). A passage whose named lines all miss is
about another line: the claim is a lead, with the reason.

A search town found near one end of the line is a search term, not proof: when it is
the only town a passage names and lies off the line, it no longer ties the passage to
the section on its own.

The distances are starting values, not measured. The first real case is the only one
they rest on, with the invented trap set in `evals/cite/data/other_line.jsonl`.
"""

import re

from src.cite.schemas import PlaceFact
from src.worked_out import geometry, places

# A named end this near the drawn line is on it.
NEAR_M = 5_000.0
# A town named alone still ties a passage to the line up to here: a town is placed at its
# centre, and a line to a city ends at its edge.
LONE_TOWN_M = 8_000.0
# The drawn line lies between two named ends when both its ends are this near the
# straight line between them: this many metres, or this share of their distance apart.
CORRIDOR_M = 15_000.0
CORRIDOR_SHARE = 0.15
# A name is placed at its town nearest the drawn line, if one is this near.
PLACE_WITHIN_M = 500_000.0

# A town's name: up to three capitalised words; a full stop ends it, but "St." does not.
_WORD = r"[A-Z][A-Za-z'’-]*"
_NAME = rf"(?:St\.\s+)?{_WORD}(?:\s+{_WORD}){{0,2}}"
_PAIRS = re.compile(
    rf"\b(?:[Bb]etween\s+({_NAME})\s+and\s+({_NAME})|[Ff]rom\s+({_NAME})\s+to\s+({_NAME}))"
)

Line = list[list[geometry.Point]]


def named_ends(text: str) -> list[tuple[str, str]]:
    """The pairs of ends a passage names, in order, as written."""
    out: list[tuple[str, str]] = []
    for m in _PAIRS.finditer(" ".join(text.split())):
        a, b = (m.group(1), m.group(2)) if m.group(1) else (m.group(3), m.group(4))
        out.append((_clean(a), _clean(b)))
    return out


def _clean(name: str) -> str:
    return name.rstrip(".").removesuffix("'s").removesuffix("’s")


def _place(name: str, lines: Line) -> places.Place | None:
    return places.nearest_named(name, lines, PLACE_WITHIN_M)


def _fits(a: places.Place, b: places.Place, lines: Line) -> bool:
    if min(geometry.to_line(a.point, lines), geometry.to_line(b.point, lines)) <= NEAR_M:
        return True
    width = max(CORRIDOR_M, CORRIDOR_SHARE * geometry.metres(a.point, b.point))
    between = [[a.point, b.point]]
    return all(geometry.to_line(end, between) <= width for end in places.line_ends(lines))


def other_line(text: str, lines: Line) -> str | None:
    """Why the passage is about another line, or None when it may be about this one (or
    names no ends this code can place)."""
    if not lines:
        return None
    pairs: list[tuple[str, str, places.Place, places.Place]] = []
    for a, b in named_ends(text):
        pa, pb = _place(a, lines), _place(b, lines)
        if pa and pb and pa != pb:
            pairs.append((a, b, pa, pb))
    if not pairs or any(_fits(pa, pb, lines) for _, _, pa, pb in pairs):
        return None
    a, b, pa, pb = pairs[0]
    km = round(min(geometry.to_line(pa.point, lines), geometry.to_line(pb.point, lines)) / 1000)
    return (
        f"the passage is about a line between {a} and {b}; the nearer of the two is {km} km "
        "from the drawn line, and the drawn line does not lie between them"
    )


def town_ties(matched: list[str], facts: list[PlaceFact]) -> str | None:
    """Why the towns the passage names do not tie it to the section, or None when they
    do (or when nothing is known of where the towns lie)."""
    if not facts:
        return None
    known = {f.name: f for f in facts}
    towns = [name for name in dict.fromkeys(matched) if name in known]
    if len(towns) != 1:
        return None
    fact = known[towns[0]]
    if fact.role == "given" or fact.metres is None or fact.metres <= LONE_TOWN_M:
        return None
    return (
        f"only {fact.name} is named, a town {round(fact.metres / 1000)} km from the drawn "
        "line; one town that far off does not tie the passage to this section"
    )
