"""A section as cite takes it in: built by code from store's reads and the person's
request. Nothing here comes from the model.

- Ids, the line type from the network, a name hint from accepted name, owner or operator
  claims (hints only: cite never claims them).
- The observation: the first printing store shows the section on, cited (`first_shown`).
  Without one there is no map year, so cite is not asked.
- Places: only the person's (plan D3), all marked given. No gazetteer, no scan reading.
- The search window: the person's years; else between the last printing without the
  section and the first with it, when store has both; else cite's own default.
- Ruled out: store's rejected claims for the attributes asked, and values the person
  turned down. Never cite's own rejections.
- States: none yet. Working them out from the traced line needs state boundaries the
  Agent does not hold yet (plan S3).
"""

import re
from dataclasses import dataclass, field
from typing import Any, Literal

from src.answer.render import Unfillable, value_words
from src.clients.store_client import objects_in
from src.config import CITE_WINDOW_YEARS
from src.flows.cite_networks import cite_network
from src.worked_out import geometry, places
from src.worked_out.context import Editions, first_shown, route_lines

# Store's attribute, as the person asks for it, to cite's (plan D1). Built is a status
# claim in store: under construction or operational, with when.
TO_CITE = {"owner": "Ownership", "diameter": "Size", "status": "YearConstructed"}
FROM_CITE = {cite: store for store, cite in TO_CITE.items()}
# The finding's word for each, as Studio shows it.
WORDS: dict[str, Literal["owner", "diameter", "built"]] = {
    "owner": "owner",
    "diameter": "diameter",
    "status": "built",
}
_YEAR = re.compile(r"\d{4}")


class NoEdition(Exception):
    """No printing store holds shows the section: there is no map year to search by."""


@dataclass
class CiteAsk:
    """What one search is for, after the guard: one section, its attributes, and what
    the person gave to steer it."""

    section_id: str
    attributes: list[str]  # store keys: owner, diameter, status
    places: list[str] = field(default_factory=list)
    years: tuple[int, int] | None = None
    ruled_out: list[tuple[str, str]] = field(default_factory=list)  # (store key, value)
    # The towns are code's, found along the traced line (places.py), not the person's.
    from_line: bool = False


def _name_hint(features: list[dict[str, Any]]) -> str | None:
    for attribute in ("name", "owner", "operator"):
        for feature in features:
            for claim in objects_in(feature, "claims"):
                if (
                    claim["attribute_key"] == attribute
                    and claim["status"] == "accepted"
                    and claim.get("value_text")
                ):
                    return str(claim["value_text"])
    return None


def cut_window(start: int, end: int, first_year: int) -> tuple[int, int]:
    """At most the years one search reads, those nearest the first printing: a line is
    most often reported as it is laid, just before a map first shows it. cite cuts a
    longer window the same way."""
    if end - start + 1 <= CITE_WINDOW_YEARS:
        return start, end
    end = min(end, max(min(first_year, end), start + CITE_WINDOW_YEARS - 1))
    return end - CITE_WINDOW_YEARS + 1, end


def default_window(first_year: int, editions: Editions) -> tuple[int, int] | None:
    """Between the last printing without it and the first with it, when store has both:
    the latest years of that gap, as many as one search reads. A line is most often
    reported as it is laid, just before a map first shows it."""
    if not editions.complete:
        return None
    earlier = [y for y in editions.years if y < first_year]
    if not earlier:
        return None
    return max(earlier[-1], first_year - CITE_WINDOW_YEARS + 1), first_year


def _rejected(features: list[dict[str, Any]], attributes: list[str]) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for feature in features:
        for claim in objects_in(feature, "claims"):
            key = claim["attribute_key"]
            if claim["status"] != "rejected" or key not in attributes or key == "status":
                continue  # a rejected status is a stage, not a year cite could rule out
            try:
                out.append((key, value_words(claim)))
            except Unfillable:  # a value with no words is not sent
                pass
    return out


def _first_shown(own: list[dict[str, Any]]) -> tuple[int, dict[str, Any]]:
    """The first printing store shows the section on, and the claim that says so.
    Raises NoEdition."""
    shown = [s for f in own if (s := first_shown(f))]
    if not shown:
        raise NoEdition(own[0]["id"])
    return min(shown, key=lambda pair: pair[0])


@dataclass
class Reasons:
    """Why one search is given what it is, for the search card to say. Never sent to
    cite: its input stays what `build` makes."""

    # kind "asked": the person's years (`asked`, before any cut); "maps": between the
    # last printing without the section (`without`) and the first with it; "open": no
    # earlier printing to search back to. `first` is always the first printing with it.
    years: dict[str, Any]
    # Each value cite is told is not the answer, and who said so: "rejected" (store's
    # rejected claim) or "asked" (the person turned it down).
    ruled_out: list[dict[str, str]]


def reasons(
    ask: CiteAsk, feature: dict[str, Any], merged: list[dict[str, Any]], editions: Editions
) -> Reasons:
    """The reasons behind `build`'s input, from the same reads. Raises NoEdition."""
    own = [feature, *merged]
    year, _ = _first_shown(own)
    if ask.years:
        years: dict[str, Any] = {"kind": "asked", "first": year, "asked": list(ask.years)}
    elif default_window(year, editions):
        without = max(y for y in editions.years if y < year)
        years = {"kind": "maps", "first": year, "without": without}
    else:
        years = {"kind": "open", "first": year}
    by: dict[tuple[str, str], str] = {}
    for pair in _rejected(own, ask.attributes):
        by.setdefault(pair, "rejected")
    for pair in ask.ruled_out:
        by.setdefault(pair, "asked")
    ruled = [{"attribute": a, "value": v, "by": who} for (a, v), who in by.items()]
    return Reasons(years=years, ruled_out=ruled)


def build(
    ask: CiteAsk,
    feature: dict[str, Any],
    merged: list[dict[str, Any]],
    pipeline: dict[str, Any] | None,
    editions: Editions,
) -> dict[str, Any]:
    """cite's input for one search. Raises NoEdition."""
    own = [feature, *merged]
    year, claim = _first_shown(own)
    source = next(
        (c.get("source_title") for c in objects_in(claim, "citations") if c.get("source_title")),
        None,
    )
    window = cut_window(*ask.years, year) if ask.years else default_window(year, editions)
    ruled = list(dict.fromkeys([*_rejected(own, ask.attributes), *ask.ruled_out]))
    entry = cite_network(feature.get("network"))
    section: dict[str, Any] = {
        "pipe_id": pipeline["id"] if pipeline else feature["id"],
        "section_id": feature["id"],
        "line_type": entry.line_type if entry else None,
        "name": _name_hint([*own, *([pipeline] if pipeline else [])]) or feature.get("label"),
        "states": [],
        "places": list(ask.places),
        # Only towns the person named count as given; towns along the line are code's.
        "places_given": [] if ask.from_line else list(ask.places),
        "observations": [{"year": year, "source": source}],
        "attributes": [TO_CITE[a] for a in ask.attributes],
        "ruled_out": [{"attribute": TO_CITE[a], "value": v} for a, v in ruled],
    }
    if window:
        section["search_window"] = {"from": window[0], "to": window[1]}
    lines = [line for f in own for line in route_lines(f)]
    if lines:
        # So cite can tell a passage about another line (src/cite/where.py).
        section["line"] = [[list(p) for p in line] for line in lines]
        section["place_facts"] = place_facts(ask, lines)
    return section


def place_facts(ask: CiteAsk, lines: list[list[geometry.Point]]) -> list[dict[str, Any]]:
    """Where each search town lies: its distance from the drawn line, and whether code
    found it at an end or passing (towns along the line), or the person gave it."""
    out: list[dict[str, Any]] = []
    for name in ask.places:
        place = places.nearest_named(name, lines)
        metres = round(geometry.to_line(place.point, lines)) if place else None
        if not ask.from_line:
            role = "given"
        else:
            role = "passed" if metres is not None and metres <= places.ALONG_M else "end"
        out.append({"name": name, "metres": metres, "role": role})
    return out


def years_in(text: str) -> set[int]:
    return {int(y) for y in _YEAR.findall(text)}
