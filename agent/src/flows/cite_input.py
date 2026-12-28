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

from src.answer.render import Unfillable, value_words
from src.clients.store_client import objects_in
from src.flows.cite_networks import CITE_FACTS, cite_network, described
from src.json_types import Json
from src.worked_out import geometry, places
from src.worked_out.context import Editions, first_shown, route_lines

# Store's attribute, as the person asks for it, to cite's (plan D1). Built is a status
# claim in store: under construction or operational, with when.
_FROM_CITE = {fact.cite: store for store, fact in CITE_FACTS.items()}
_YEAR = re.compile(r"\d{4}")


def to_cite(attribute: str) -> str:
    """cite's name for a fact: its own for the ones it knows, store's key for any other."""
    return CITE_FACTS[attribute].cite if attribute in CITE_FACTS else attribute


def from_cite(attribute: str) -> str | None:
    """Store's key; None for the line type, which is never asked for."""
    if attribute == "LineType":
        return None
    return _FROM_CITE.get(attribute, attribute)


def finding_word(attribute: str) -> str:
    """The finding's word for a fact, as Studio shows it."""
    return CITE_FACTS[attribute].finding if attribute in CITE_FACTS else attribute


class NoEdition(Exception):
    """No printing store holds shows the section: there is no map year to search by."""


@dataclass
class CiteAsk:
    """What one search is for, after the guard: one section, its attributes, and what
    the person gave to steer it."""

    section_id: str
    attributes: list[str]  # store keys: owner, diameter, status or any other searchable
    places: list[str] = field(default_factory=list)
    years: tuple[int, int] | None = None
    ruled_out: list[tuple[str, str]] = field(default_factory=list)  # (store key, value)
    # The towns are code's, found along the traced line (places.py), not the person's.
    from_line: bool = False
    # Asked for as well, and not something a source can be searched for.
    left_out: list[str] = field(default_factory=list)
    # The person took the years off the card: no window, not even the maps'.
    no_years: bool = False


def window_of(ask: CiteAsk, first_year: int, editions: Editions) -> tuple[int, int] | None:
    if ask.no_years:
        return None
    return ask.years or default_window(first_year, editions)


def _name_hint(features: list[Json]) -> str | None:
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


def default_window(first_year: int, editions: Editions) -> tuple[int, int] | None:
    """From the last printing without it to the first with it, when store has both."""
    earlier = [y for y in editions.years if y < first_year]
    return (earlier[-1], first_year) if editions.complete and earlier else None


def _rejected(features: list[Json], attributes: list[str]) -> list[tuple[str, str]]:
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


def _first_shown(own: list[Json]) -> tuple[int, Json]:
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

    # kind "asked": the person's years (`asked`); "maps": between the
    # last printing without the section (`without`) and the first with it; "open": no
    # earlier printing to search back to. `first` is always the first printing with it.
    years: Json
    # Each value cite is told is not the answer, and who said so: "rejected" (store's
    # rejected claim) or "asked" (the person turned it down).
    ruled_out: list[dict[str, str]]


def reasons(ask: CiteAsk, feature: Json, merged: list[Json], editions: Editions) -> Reasons:
    """The reasons behind `build`'s input, from the same reads. Raises NoEdition."""
    own = [feature, *merged]
    year, _ = _first_shown(own)
    if ask.years:
        years: Json = {"kind": "asked", "first": year, "asked": list(ask.years)}
    elif window_of(ask, year, editions):
        without = max(y for y in editions.years if y < year)
        years = {"kind": "maps", "first": year, "without": without}
    else:
        years = {"kind": "open", "first": year}
    by: dict[tuple[str, str], str] = {}
    for pair in _rejected(own, ask.attributes):
        by.setdefault(pair, "rejected")
    for pair in ask.ruled_out:
        if pair[0] in ask.attributes:
            by.setdefault(pair, "asked")
    ruled = [{"attribute": a, "value": v, "by": who} for (a, v), who in by.items()]
    return Reasons(years=years, ruled_out=ruled)


def build(
    ask: CiteAsk,
    feature: Json,
    merged: list[Json],
    pipeline: Json | None,
    editions: Editions,
) -> Json:
    """cite's input for one search. Raises NoEdition."""
    own = [feature, *merged]
    year, claim = _first_shown(own)
    source = next(
        (c.get("source_title") for c in objects_in(claim, "citations") if c.get("source_title")),
        None,
    )
    window = window_of(ask, year, editions)
    ruled = [
        pair
        for pair in dict.fromkeys([*_rejected(own, ask.attributes), *ask.ruled_out])
        if pair[0] in ask.attributes
    ]
    entry = cite_network(feature.get("network"))
    section: Json = {
        "pipe_id": pipeline["id"] if pipeline else feature["id"],
        "section_id": feature["id"],
        "line_type": entry.line_type if entry else None,
        "name": _name_hint([*own, *([pipeline] if pipeline else [])]) or feature.get("label"),
        "states": [],
        "places": list(ask.places),
        # Only towns the person named count as given; towns along the line are code's.
        "places_given": [] if ask.from_line else list(ask.places),
        "observations": [{"year": year, "source": source}],
        "attributes": [to_cite(a) for a in ask.attributes],
        "ruled_out": [{"attribute": to_cite(a), "value": v} for a, v in ruled],
    }
    if facts := [f for a in ask.attributes if (f := described(a))]:
        section["facts"] = facts
    if window:
        section["search_window"] = {"from": window[0], "to": window[1]}
    lines = [line for f in own for line in route_lines(f)]
    if lines:
        # So cite can tell a passage about another line (src/cite/where.py).
        section["line"] = [[list(p) for p in line] for line in lines]
        section["place_facts"] = place_facts(ask, lines)
    return section


def place_facts(ask: CiteAsk, lines: list[list[geometry.Point]]) -> list[Json]:
    """Where each search town lies: its distance from the drawn line, and whether code
    found it at an end or passing (towns along the line), or the person gave it."""
    out: list[Json] = []
    for name in ask.places:
        place = places.nearest_named(name, lines)
        metres = round(geometry.to_line(place.point, lines)) if place else None
        if not ask.from_line:
            role = "given"
        else:
            role = "passed" if metres is not None and metres <= places.ALONG_M else "end"
        out.append(
            {"name": name, "metres": metres, "role": role, "state": place.state if place else None}
        )
    return out


def years_in(text: str) -> set[int]:
    return {int(y) for y in _YEAR.findall(text)}
