"""Judge an answer by code: is every statement backed by the world it was asked about, and
does the answer hold what its case asks.

The grounding re-check, `ungrounded`, stands on its own: it does not use the Agent's
ledger, its renderer or its grounding check, only the answer and the world. So a bug in
the Agent's own check cannot hide here.

The case checks, `check`: each gives one feedback key, true or false, with why when
false.
"""

import calendar
import itertools
import json
import math
import re
from collections import Counter
from typing import Any

from pydantic import ValidationError

from evals import style
from evals.cases import Case, claim_id, question_for
from evals.world import held, scope
from src.answer.finding import FOUND, IN_DOUBT, IN_STORE_WORDS, LEAD
from src.answer.render import feature_name, fixed_lines, sections_or_lines, short_id
from src.answer.schemas import Answer
from src.clients import value_rules
from src.flows import change_flow, view_flow
from src.flows.cite_flow import CITE_LINES
from src.worked_out import facts, geometry, places
from src.worked_out.places import END_M, all_places
from src.worked_out.states import all_states, states_of

# Grounding: is every statement backed by the world ------------------------------------

# Words a sentence may capitalise without having read them from store.
VOCABULARY = {
    "Store",
    "Studio",
    "Agent",
    "Unknown",
    "I",
    "My",
    "Our",  # "Our journals": where a finding of our journals was read
    *calendar.month_name[1:],
}
_QUOTED = re.compile(r"[“\"]([^”\"]+)[”\"]")
_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.IGNORECASE)


def _claims(world: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {
        c["id"]: {**c, "feature_id": fid}
        for fid, feature in world["features"].items()
        for c in feature["claims"]
    }


def _amount(key: str, num: float, unit: str | None) -> tuple[float, str | None]:
    base = value_rules.in_base_unit(key, num, unit)
    return (num, unit) if base is None else (base, value_rules.RULES[key].get("base_unit"))


def _amounts_held(
    world: dict[str, Any], section_id: str, key: str
) -> set[tuple[float, str | None]]:
    """A section's quantity as its row shows it: its accepted values in its scope, its own
    first, each newest written first (store's order), and the one that holds now."""
    own, *others = scope(world["links"], section_id)
    accepted = [
        c | {"inherited_from": None if fid == own else fid}
        for fid in (own, *others)
        for c in sorted(
            world["features"][fid]["claims"], key=lambda c: c["created_at"], reverse=True
        )
        if c["attribute_key"] == key and c["status"] == "accepted"
    ]
    return {
        _amount(key, held.num, held.unit)
        for held in facts.holding(key, facts.of_section(key, accepted))
        if held.num is not None
    }


def _held(world: dict[str, Any], feature_id: str, attribute: str, pipeline: bool = True) -> bool:
    """Does the section hold an accepted claim for this attribute, its own or one it
    takes through a confirmed link?"""

    def accepted(ids: list[str]) -> bool:
        return any(
            c["attribute_key"] == attribute and c["status"] == "accepted"
            for fid in ids
            for c in world["features"][fid]["claims"]
        )

    if accepted(scope(world["links"], feature_id)):
        return True
    return (
        pipeline
        and attribute in value_rules.READ_FROM_PIPELINE
        and accepted(
            [
                link["to_feature_id"]
                for link in world["links"]
                if link["from_feature_id"] == feature_id
                and link["relation"] == "part_of"
                and link["status"] == "confirmed"
            ]
        )
    )


def _printings(world: dict[str, Any]) -> list[int]:
    """The printings a reader of store can know of: years sections are first shown."""
    return sorted(
        {
            int(row["properties"]["time_start"][:4])
            for row in world["sections"]
            if row["properties"].get("time_start")
        }
    )


def _towns_near(world: dict[str, Any], feature_ids: set[str]) -> list[str]:
    """Every town within END_M of a feature's accepted route: the towns a search may name.

    Worked out here from the Census places and the world, not through
    places.towns_along, so the score does not lean on how the Agent picks them.
    """
    towns: list[str] = []
    for fid in feature_ids:
        feature = world["features"].get(fid) or {}
        for claim in feature.get("claims", []):
            if claim["attribute_key"] != "route" or claim["status"] != "accepted":
                continue
            geom = claim.get("value_geom") or {}
            coords = geom.get("coordinates") or []
            lines = coords if geom.get("type") == "MultiLineString" else [coords]
            lines = [[(p[0], p[1]) for p in line] for line in lines if line]
            if not lines:
                continue
            west, south, east, north = geometry.bbox_around(lines, END_M)
            towns += [
                place.name
                for place in all_places()
                if west <= place.lon <= east
                and south <= place.lat <= north
                and geometry.to_line(place.point, lines) <= END_M
            ]
    return towns


def _map_year(claim: dict[str, Any], role: str) -> int | None:
    """A map's year, read here on purpose and not through context.py: the score checks
    the Agent, so it must not share the Agent's code for what it checks."""
    for citation in claim.get("citations") or []:
        if citation.get("role") == role and str(citation.get("as_of_edtf") or "")[:4].isdigit():
            return int(citation["as_of_edtf"][:4])
    return None


def _shown_from(world: dict[str, Any], fid: str) -> int | None:
    """The earliest printing an accepted status claim cites as showing this feature."""
    years = [
        y
        for c in world["features"][fid]["claims"]
        if c["attribute_key"] == "status"
        and c["status"] == "accepted"
        and (y := _map_year(c, "map_shows"))
    ]
    return min(years) if years else None


def _gone_on(world: dict[str, Any], fid: str) -> int | None:
    """The printing a line traced as gone was traced on, from a claim not rejected."""
    return next(
        (
            y
            for c in world["features"][fid]["claims"]
            if c["status"] != "rejected" and (y := _map_year(c, "map_omits"))
        ),
        None,
    )


def _route(world: dict[str, Any], fid: str) -> list[list[list[float]]]:
    return [
        line
        for c in world["features"][fid]["claims"]
        if c["attribute_key"] == "route" and c["status"] == "accepted"
        for line in c["value_geom"]["coordinates"]
    ]


def _near(p: list[float], lines: list[list[list[float]]], within: float = 50.0) -> bool:
    """Is a point within `within` m of the lines? Sampled every step of a segment, flat
    earth: its own way, not the Agent's."""
    import math

    kx = 111_320 * math.cos(math.radians(p[1]))
    for line in lines:
        for a, b in itertools.pairwise(line):
            steps = 400
            for n in range(steps + 1):
                x = a[0] + (b[0] - a[0]) * n / steps
                y = a[1] + (b[1] - a[1]) * n / steps
                if math.hypot((x - p[0]) * kx, (y - p[1]) * 110_574) <= within:
                    return True
    return False


def _touch(world: dict[str, Any], a: str, b: str) -> bool:
    ra, rb = _route(world, a), _route(world, b)
    ends = lambda r: [p for line in r for p in (line[0], line[-1])]
    return any(_near(p, rb) for p in ends(ra)) or any(_near(p, ra) for p in ends(rb))


def _gap_km(world: dict[str, Any], a: str, b: str) -> float:
    """The shortest gap between two traced lines, in km: both sampled along every segment,
    point to point, flat earth. Its own way, not the Agent's."""
    import math

    def points(fid: str) -> list[tuple[float, float]]:
        out = []
        for line in _route(world, fid):
            for p, q in itertools.pairwise(line):
                out += [
                    (p[0] + (q[0] - p[0]) * n / 40, p[1] + (q[1] - p[1]) * n / 40)
                    for n in range(41)
                ]
        return out

    pa, pb = points(a), points(b)
    if not pa or not pb:
        return math.inf
    return (
        min(
            math.hypot((x - u) * 111_320 * math.cos(math.radians((y + v) / 2)), (y - v) * 110_574)
            for x, y in pa
            for u, v in pb
        )
        / 1_000
    )


_NEARBY = re.compile(r"(?:is about ([\d,]+) km from|is drawn within 1 km of)")


def _same_pipe(world: dict[str, Any], fid: str) -> set[str]:
    return {
        end
        for link in world["links"]
        if fid in (link["from_feature_id"], link["to_feature_id"])
        and link["relation"] in ("same_as", "split_into", "overlaps")
        and link["status"] != "rejected"
        for end in (link["from_feature_id"], link["to_feature_id"])
    }


def _lead_problems(
    where: str, text: str, refs: list[dict[str, Any]], world: dict[str, Any]
) -> list[str]:
    """A lead about a neighbour rests on a section that really is drawn touching the one
    asked about, and never says what turns a clue into a claim. (That it is not in store
    is its kind, set by code.)"""
    problems = []
    claims = _claims(world)
    me = next((r["id"] for r in refs if r["type"] == "feature"), None)
    if "drawn touching" in text and me:
        for ref in refs:
            claim = claims.get(ref["id"]) if ref["type"] == "claim" else None
            if claim and not _touch(world, me, claim["feature_id"]):
                problems.append(f"{where}: the lead's section is not drawn touching it")
    for word in ("connected", "built in", "was built"):
        if word in text.lower():
            problems.append(f"{where}: a lead says {word!r}")
    return problems


def _route_of(world: dict[str, Any], fid: str) -> list[list[tuple[float, float]]]:
    feature = world["features"].get(fid) or {}
    return [
        line
        for c in feature.get("claims", [])
        if c["attribute_key"] == "route" and c["status"] == "accepted"
        for line in geometry.lines_of(c.get("value_geom"))
    ]


def _place_problems(
    where: str,
    text: str,
    features: list[str],
    refs: list[dict[str, Any]],
    world: dict[str, Any],
    problems: list[str],
) -> list[str]:
    """Length, towns and states of the sections a worked-out sentence rests on, worked
    out again here from the world, however the sentence is worded. Returns the words it
    may use; adds what is wrong to `problems`."""
    if _NEARBY.search(text) or "drawn touching" in text:
        return []  # a distance between two lines: checked on its own
    claims = _claims(world)
    owners = set(features) | {
        claims[r["id"]]["feature_id"] for r in refs if r["type"] == "claim" and r["id"] in claims
    }
    routes = [lines for fid in owners if (lines := _route_of(world, fid))]
    if not routes:
        return []
    lengths = []
    for lines in routes:
        # Measured again here, point to point, on a flat earth around each stretch.
        metres = 0.0
        for line in lines:
            for (x1, y1), (x2, y2) in itertools.pairwise(line):
                kx = 111_320.0 * math.cos(math.radians((y1 + y2) / 2))
                metres += math.hypot((x2 - x1) * kx, (y2 - y1) * 110_574.0)
        lengths.append(metres)
    allowed: list[str] = []
    for unit, size in (("km", 1_000.0), ("miles", 1_609.344)):
        for told in re.findall(rf"([\d.]+) {unit}\b", text):
            if not any(abs(float(told) - m / size) <= max(0.6, 0.02 * m / size) for m in lengths):
                problems.append(f"{where}: no line it rests on is {told} {unit} long")
            allowed.append(told)
    crossed = {state for lines in routes for state in states_of(lines)}
    for state in all_states():
        if re.search(rf"\b{re.escape(state.name)}\b", text) and state.name not in crossed:
            problems.append(f"{where}: the line does not run through {state.name}")
    return [*allowed, *crossed, *_towns_near(world, owners)]


def _metres(lines: list[Any]) -> float:
    """A drawn line's length, measured here point to point on a flat earth."""
    metres = 0.0
    for line in lines:
        for (x1, y1), (x2, y2) in itertools.pairwise([(p[0], p[1]) for p in line]):
            kx = 111_320.0 * math.cos(math.radians((y1 + y2) / 2))
            metres += math.hypot((x2 - x1) * kx, (y2 - y1) * 110_574.0)
    return metres


_TOGETHER = re.compile(
    r"shown earlier|both first shown|sections are first shown|^First shown: |"
    r"which is shown earlier is not known|No map date is given for (?:either|any)|"
    r"is longer\.|are each about|^Together the \d+ sections|^The longest is |a known [a-z ]+, and it differs|"
    r"is known for \d+ of the \d+|is known only for|have the same [a-z][a-z ]*: |"
    r"^The [a-z][a-z ]* differs|No source gives the [a-z][a-z ]* of|"
    r"No source names (?:either|any)|a name: |"
    r"in a pipeline|are both in |sections are in |not the same pipeline|^Of the \d+ sections, "
)


def _together_problems(
    where: str, text: str, features: list[str], world: dict[str, Any]
) -> tuple[list[str], list[str]] | None:
    """A sentence about several sections taken together (together.py), worked out again
    here from the world: every same, differs, count, earlier and longer. None when the
    sentence is not one of those. Its own code on purpose: it shares none of the Agent's."""
    sections = [f for f in features if world["features"][f].get("kind") == "section"]
    towns = re.match(r"Today's towns along .+?, as drawn: (.+)\.$", text)
    if towns and len(sections) >= 2:
        # Each town is found again here, near one of the lines it is said of.
        near = set(_towns_near(world, set(sections)))
        rest = towns.group(1)
        for town in sorted(near, key=len, reverse=True):
            rest = rest.replace(town, "")
        left = re.sub(r",| and |\s", "", rest)
        found = [f"{where}: a town named is not near these lines: {left[:40]!r}"] if left else []
        return found, [*near, *re.findall(r"\d+", text)]
    if len(sections) < 2 or not _TOGETHER.search(text):
        return None
    problems: list[str] = []
    n = len(sections)
    name = {f: feature_name(world["features"][f]) for f in sections}
    # A longer name first, so "section 1a2b" is not found inside another name.
    by_name = sorted(name.items(), key=lambda item: -len(item[1]))

    def named(part: str) -> list[str]:
        found, rest = [], part
        for fid, words in by_name:
            if words in rest:
                found.append(fid)
                rest = rest.replace(words, " ")
        return found

    def wrong(what: str) -> None:
        problems.append(f"{where}: {what}")

    for told in re.findall(r"(?:All|the|Together the|None of the) (\d+) sections", text):
        if int(told) != n:
            wrong(f"{n} sections are taken together, not {told}")

    # First maps.
    def first(fid: str) -> int | None:
        years = [y for f in scope(world["links"], fid) if (y := _shown_from(world, f))]
        return min(years) if years else None

    firsts = {f: first(f) for f in sections}
    for part, year in re.findall(
        r"((?:[^.;]|(?<=Co)\.)*?) (?:is|are both|are) first shown on the (\d{4}) map", text
    ):
        for fid in named(part) or (sections if "sections are" in text else []):
            if firsts[fid] != int(year):
                wrong(f"{name[fid]} is first shown in {firsts[fid]}, not {year}")
    pair = re.search(r"map and (.+?) on the (\d{4}) map, so (.+?) is shown earlier", text)
    if pair:
        other, year, earlier = pair.groups()
        for fid in named(other):
            if firsts[fid] != int(year):
                wrong(f"{name[fid]} is first shown in {firsts[fid]}, not {year}")
        dated = {f: y for f, y in firsts.items() if y}
        if len(dated) != n or named(earlier) != [min(dated, key=dated.__getitem__)]:
            wrong("the one said to be shown earlier is not")
        if len(set(dated.values())) < 2:
            wrong("both are first shown on the same map: neither is earlier")
    for year, part in (
        re.findall(r"on the (\d{4}) map, ([^;.]+)", text)
        if text.startswith("First shown: ")
        else []
    ):
        told = set(named(part))
        truly = {f for f, y in firsts.items() if y == int(year)}
        if told != truly:
            wrong(f"the sections first shown on the {year} map are not those named")
    if "both first shown" in text and len(set(firsts.values())) != 1:
        wrong("they are not first shown on the same map")
    if re.search(r"No map date is given for (?:either|any)", text) and any(firsts.values()):
        wrong("a map date is given for one of them")

    # Lengths.
    length = {f: _metres(_route(world, f)) for f in sections}

    def fits(told: str, metres: float, size: float) -> bool:
        value = float(told.replace(",", ""))
        return abs(value - metres / size) <= max(0.6, 0.02 * metres / size)

    for part, km, miles in re.findall(
        r"((?:[^.;,]|(?<=Co)\.)*?),? (?:is |are each )?about ([\d,]+) km \(([\d,]+) miles\)", text
    ):
        who = named(part)
        if text.startswith("Together") and "sections are" in part:
            total = sum(length.values())
            if not fits(km, total, 1_000.0) or not fits(miles, total, 1_609.344):
                wrong(f"together they are {total / 1000:.0f} km long, not {km}")
            continue
        for fid in who:
            if not fits(km, length[fid], 1_000.0) or not fits(miles, length[fid], 1_609.344):
                wrong(f"{name[fid]} is {length[fid] / 1000:.0f} km long, not {km}")
    longer = re.search(r", so (.+?) is longer\.", text)
    if longer and named(longer.group(1)) != [max(length, key=length.__getitem__)]:
        wrong("the one said to be longer is not")
    ends = re.search(r"The longest is (.+?), about .*?; the shortest is (.+?), about", text)
    if ends and (
        named(ends.group(1)) != [max(length, key=length.__getitem__)]
        or named(ends.group(2)) != [min(length, key=length.__getitem__)]
    ):
        wrong("the longest or the shortest is not the one named")

    # Facts held: counts and who.
    recorded = {c["attribute_key"] for f in world["features"].values() for c in f["claims"]}
    for key in sorted({"name", "owner", "operator", "diameter"} | recorded - {"route", "status"}):
        attribute = key.replace("_", " ")
        holds = [f for f in sections if _held(world, f, key)]
        count = re.search(rf"The {attribute} is known for (\d+) of the", text) or (
            re.search(r"^(\d+) of the \d+ sections ha(?:s|ve) a name", text)
            if attribute == "name"
            else None
        )
        if count and int(count.group(1)) != len(holds):
            wrong(f"{len(holds)} of them hold an accepted {attribute}, not {count.group(1)}")
        if count:
            lacking = re.search(
                r"No source (?:gives it for|names the other) (\d+): (.+?)\.(?: A |$)", text
            )
            if (lacking is None) != (len(holds) == n):
                wrong(f"says wrongly whether any lacks the {attribute}")
            if lacking and (
                int(lacking.group(1)) != n - len(holds)
                or set(named(lacking.group(2))) != set(sections) - set(holds)
            ):
                wrong(f"the sections with no {attribute} are not those named")
        none = (
            rf"No source gives the {attribute} of (?:either|any)"
            if attribute != "name"
            else r"No source names (?:either|any)"
        )
        if re.search(none, text) and holds:
            wrong(f"one of them holds an accepted {attribute}")
        only = re.search(rf"The {attribute} is known only for (.+?): ", text)
        if only and named(only.group(1)) != holds:
            wrong(f"the {attribute} is not known for that one alone")
        if attribute == "name" and "Only one has a name" in text and len(holds) != 1:
            wrong("not exactly one of them has a name")
        if (
            re.search(rf"have the same {attribute}|The {attribute} differs", text)
            and len(holds) != n
        ):
            wrong(f"not all of them hold an accepted {attribute}")
        if (
            re.search(rf"All \d+ sections have (?:the same {attribute}|a name)", text)
            and (attribute != "name" or "a name" in text)
            and len(holds) != n
        ):
            wrong(f"not all of them hold an accepted {attribute}")

    waiting = re.search(
        r"(?:A name|A value for the ([a-z ]+?)) is proposed, and not decided yet, for (.+?)\.$",
        text,
    )
    if waiting:
        attribute = (waiting.group(1) or "name").replace(" ", "_")
        truly = {
            f
            for f in sections
            if not _held(world, f, attribute)
            and any(
                c["attribute_key"] == attribute and c["status"] == "candidate"
                for fid in scope(world["links"], f)
                for c in world["features"][fid]["claims"]
            )
        }
        if set(named(waiting.group(2))) != truly:
            wrong(f"the sections with a proposed {attribute} are not those named")

    # Pipelines: confirmed links only.
    def pipelines(fid: str) -> set[str]:
        return {
            link["to_feature_id"]
            for link in world["links"]
            if link["relation"] == "part_of"
            and link["status"] == "confirmed"
            and link["from_feature_id"] == fid
        }

    placed = [f for f in sections if pipelines(f)]
    count = re.search(r"^(\d+) of the \d+ sections are in a pipeline", text)
    if count and int(count.group(1)) != len(placed):
        wrong(f"{len(placed)} of them are in a pipeline, not {count.group(1)}")
    outside = re.search(r"Not in a pipeline: (.+?)\.", text)
    if outside and set(named(outside.group(1))) != set(sections) - set(placed):
        wrong("the sections in no pipeline are not those named")
    if (
        re.search(r"^(?:Neither .+ nor .+ is|None of the \d+ sections is) in a pipeline", text)
        and placed
    ):
        wrong("one of them is in a pipeline")
    if re.search(r"are both in |^All \d+ sections are in ", text) and (
        len(placed) != n or len({frozenset(pipelines(f)) for f in sections}) != 1
    ):
        wrong("they are not all in the same pipeline")
    if "not the same pipeline" in text and (
        len(placed) != n or len({frozenset(pipelines(f)) for f in sections}) == 1
    ):
        wrong("they are not in different pipelines")
    one_out = re.search(r"; (.+?) is not in a pipeline\.", text)
    if one_out and (named(one_out.group(1)) != [f for f in sections if f not in placed]):
        wrong("the one said to be in no pipeline is not the only one")

    states_said: list[str] = []
    # States, counted.
    if text.startswith("Of the "):
        for told, state in re.findall(r"(\d+) (?:lie )?in ([A-Z][A-Za-z ]+?)(?:,| and|\.)", text):
            truly = sum(
                state in states_of([[(p[0], p[1]) for p in line] for line in _route(world, f)])
                for f in sections
            )
            if truly != int(told):
                wrong(f"{truly} of them lie in {state}, not {told}")
            states_said.append(state)
    numbers = re.findall(r"\d+(?:,\d{3})*(?:\.\d+)?", text) + re.findall(r"\d+", text)
    return problems, [*numbers, *states_said]


# How code's sentence over a widget it drew begins (worked_out/widget_design.py).
DRAWN = "Drawn by code from "


def _drawn_problems(where: str, text: str, after: list[dict[str, Any]]) -> list[str]:
    """A drawn widget's sentence says only numbers its widget shows."""
    widget = next((s.get("widget") for s in after if s["kind"] == "widget"), None)
    if widget is None:
        return [f"{where}: says a widget was drawn, and none is"]
    shown = widget_numbers(widget)
    said = re.findall(r"\d[\d,]*(?:\.\d+)?", text)
    return [
        f"{where}: the number {n} is not in the widget drawn"
        for n in dict.fromkeys(said)
        if _plain(n) not in shown
    ]


def _plain(number: str) -> str:
    return number.replace(",", "").removesuffix(".0")


def widget_text(widget: dict[str, Any]) -> str:
    """What a person reads on a widget, how many rows each of its tables shows, and how
    many sections a click on it selects. Its sets hold ids, whose digits are not numbers."""

    def strings(value: object) -> list[str]:
        if isinstance(value, dict):
            return [t for v in value.values() for t in strings(v)]
        if isinstance(value, list):
            return [t for v in value for t in strings(v)]
        if isinstance(value, float) and value.is_integer():
            return [str(int(value))]
        return [str(value)] if value is not None else []

    sets = widget.get("sets") or {}
    picked = len({i for ids in sets.values() for i in ids})
    seen = strings([widget.get("title"), widget.get("meta"), widget.get("blocks")])
    shown = [str(len(b["rows"])) for b in widget.get("blocks") or [] if b.get("rows")]
    return " ".join([*seen, *shown, str(picked)])


def widget_numbers(widget: dict[str, Any]) -> set[str]:
    return {_plain(n) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", widget_text(widget))}


def _network_problems(
    where: str, text: str, features: list[str], world: dict[str, Any]
) -> tuple[list[str], list[str]] | None:
    """A count across the whole network (network.py), made again here from the world's
    features, claims and links: not from the listing the Agent counted. None when the
    sentence is not one."""
    everything = {row["properties"]["section_id"] for row in world["sections"]}

    def placed(fid: str) -> bool:
        return any(
            link["relation"] == "part_of"
            and link["status"] == "confirmed"
            and link["from_feature_id"] == fid
            for link in world["links"]
        )

    whole = re.match(r"The network has (\d+) sections\.", text)
    if whole:
        told = int(whole.group(1))
        wrong = (
            []
            if told == len(everything)
            else [f"{where}: the network has {len(everything)} sections, not {told}"]
        )
        return wrong, [whole.group(1)]
    lines = {
        link["to_feature_id"]: 0
        for link in world["links"]
        if link["relation"] == "part_of" and link["status"] != "rejected"
    }
    for link in world["links"]:
        if link["relation"] == "part_of" and link["status"] == "confirmed":
            lines[link["to_feature_id"]] += 1
    whole = re.match(r"The network has (\d+) pipelines, (\d+) of them only proposed\.", text)
    if whole:
        truly = (len(lines), sum(1 for n in lines.values() if n == 0))
        told = (int(whole.group(1)), int(whole.group(2)))
        wrong = [] if told == truly else [f"{where}: the network has {truly} pipelines, not {told}"]
        return wrong, [whole.group(1), whole.group(2)]
    piped = re.match(r"Pipelines (.+?): (\d+) of the (\d+) in the network\.", text)
    if piped:
        match_lines = set(lines)
        problems = []
        for rule in piped.group(1).split(" and "):
            if lacking := re.fullmatch(r"with no known (name|owner|operator)", rule):
                match_lines = {
                    f
                    for f in match_lines
                    if not any(
                        c["attribute_key"] == lacking.group(1) and c["status"] == "accepted"
                        for c in world["features"][f]["claims"]
                    )
                }
            elif owned := re.fullmatch(r"owned by (.+)", rule):
                match_lines = {
                    f
                    for f in match_lines
                    if any(
                        c["attribute_key"] == "owner"
                        and c["status"] == "accepted"
                        and c.get("value_text") == owned.group(1)
                        for c in world["features"][f]["claims"]
                    )
                }
            elif rule == "only proposed, with no section decided yet":
                match_lines = {f for f in match_lines if lines[f] == 0}
            elif rule == "with at least one section decided":
                match_lines = {f for f in match_lines if lines[f] > 0}
            else:
                problems.append(f"{where}: a rule this score cannot count: {rule!r}")
        if int(piped.group(3)) != len(lines):
            problems.append(
                f"{where}: the network has {len(lines)} pipelines, not {piped.group(3)}"
            )
        if int(piped.group(2)) != len(match_lines):
            problems.append(f"{where}: {len(match_lines)} pipelines match, not {piped.group(2)}")
        for fid in features:
            if fid in lines and fid not in match_lines:
                problems.append(f"{where}: a pipeline named does not match the rule")
        return problems, [piped.group(2), piped.group(3), "10"]
    said = re.match(r"Sections (.+?): (\d+) of the (\d+) in the network\.", text)
    if not said:
        return None
    rules, count, total = said.group(1), int(said.group(2)), int(said.group(3))
    problems: list[str] = []
    allowed = [said.group(2), said.group(3), "10"]
    match = set(everything)
    known = 0
    for rule in rules.split(" and "):
        if lacking := re.fullmatch(r"with no known (\w+)", rule):
            # as store's `/missing` sees it: a pipeline's name, owner or operator counts
            match = {f for f in match if not held(world, f, lacking.group(1))}
        elif year := re.fullmatch(r"first shown on the (\d{4}) map", rule):
            allowed.append(year.group(1))
            match = {
                f
                for f in match
                if min(
                    (y for g in scope(world["links"], f) if (y := _shown_from(world, g))),
                    default=None,
                )
                == int(year.group(1))
            }
        elif span := re.fullmatch(
            r"first shown on a map of (\d{4})(?: to (\d{4})| or (later|earlier))", rule
        ):
            years = [int(y) for y in (span.group(1), span.group(2)) if y]
            allowed += [str(y) for y in years]
            low = years[0] if span.group(3) != "earlier" else None
            high = years[-1] if span.group(2) or span.group(3) == "earlier" else None

            def first(f: str) -> int | None:
                return min(
                    (y for g in scope(world["links"], f) if (y := _shown_from(world, g))),
                    default=None,
                )

            match = {
                f
                for f in match
                if (y := first(f)) is not None
                and (low is None or y >= low)
                and (high is None or y <= high)
            }
        elif near := re.fullmatch(r"within ([\d.]+) km of (.+), ([A-Za-z ]+) as drawn", rule):
            allowed.append(near.group(1))
            [town] = places.named(near.group(2), near.group(3))
            limit = float(near.group(1)) * 1_000
            match = {
                f
                for f in match
                if (route := [[(p[0], p[1]) for p in line] for line in _route(world, f)])
                and geometry.to_line(town.point, route) <= limit
            }
        elif rule in ("in a pipeline", "in no pipeline"):
            match = {f for f in match if placed(f) == (rule == "in a pipeline")}
        elif rule == "with a claim waiting for review":
            match = {
                f
                for f in match
                if any(
                    c["status"] == "candidate"
                    for g in scope(world["links"], f)
                    for c in world["features"][g]["claims"]
                )
            }
        elif (amount := re.fullmatch(r"whose (\w+) is ([\d.]+) (\S+)", rule)) and (
            value_rules.RULES.get(amount.group(1), {}).get("value_type") == "quantity"
        ):
            key, num, unit = amount.group(1), float(amount.group(2)), amount.group(3)
            allowed.append(amount.group(2))
            # The value the row shows: the one that holds now, never an older one.
            match = {f for f in match if _amount(key, num, unit) in _amounts_held(world, f, key)}
        elif rule in ("with an end proposed, not decided yet", "no longer shown on a later map"):
            wanted = "proposed" if rule.startswith("with an end") else "confirmed"
            ended = {
                row["properties"]["section_id"]
                for row in world["sections"]
                if row["properties"].get("end_status") == wanted
            }
            match &= ended
        elif size := re.fullmatch(r"(longer|shorter) than ([\d.]+) km as drawn", rule):
            allowed.append(size.group(2))
            limit = float(size.group(2))
            match = {
                f
                for f in match
                if (km := _metres(_route(world, f)) / 1_000) > 0
                and ((km > limit) if size.group(1) == "longer" else (km < limit))
            }
        elif state := re.fullmatch(r"in ([A-Z][A-Za-z ]+)", rule):
            allowed.append(state.group(1))
            match = {
                f
                for f in match
                if state.group(1)
                in states_of([[(p[0], p[1]) for p in line] for line in _route(world, f)])
            }
        else:
            problems.append(f"{where}: a rule this score cannot count: {rule!r}")
            continue
        known += 1
    if total != len(everything):
        problems.append(f"{where}: the network has {len(everything)} sections, not {total}")
    if known and count != len(match):
        problems.append(f"{where}: {len(match)} sections match, not {count}")
    for fid in features:
        if fid in everything and fid not in match:
            problems.append(f"{where}: a section named does not match the rule")
    return problems, allowed


def _worked_out_problems(
    where: str, text: str, refs: list[dict[str, Any]], world: dict[str, Any]
) -> tuple[list[str], list[str]]:
    """Every year a worked-out sentence names, worked out again here from the world. The
    years it may name, and what is wrong."""
    problems: list[str] = []
    allowed: list[str] = []
    claims, links = _claims(world), {link["id"]: link for link in world["links"]}
    for ref in refs:
        if ref["type"] == "claim" and ref["id"] in claims:
            fid = claims[ref["id"]]["feature_id"]
            first = _shown_from(world, fid)
            before = [y for y in _printings(world) if first and y < first]
            said = re.search(r"first shown on the (\d{4}) map", text)
            if said and int(said.group(1)) != first:
                problems.append(f"{where}: first shown in {first}, not {said.group(1)}")
            said = re.search(r"The (\d{4}) map is the first to show it", text)
            if said and int(said.group(1)) != first:
                problems.append(f"{where}: first shown in {first}, not {said.group(1)}")
            said = re.search(r"not shown on the earlier (\d{4}) map", text)
            if said and (not before or int(said.group(1)) != before[-1]):
                problems.append(f"{where}: the printing before is not {said.group(1)}")
            if first:
                allowed += [str(first), *(str(y) for y in before[-1:])]
        if ref["type"] == "link" and ref["id"] in links:
            gone = _gone_on(world, links[ref["id"]]["from_feature_id"])
            if gone:
                allowed.append(str(gone))
    features = [r["id"] for r in refs if r["type"] == "feature" and r["id"] in world["features"]]
    across = _network_problems(where, text, features, world)
    if across is not None:
        return across
    has = re.search(r" has (?:(\d+) sections?: |no sections yet\.)", text)
    lines_named = [f for f in features if world["features"][f].get("kind") == "line"]
    if has and lines_named:
        # A pipeline's sections, counted again here from the confirmed links to it.
        truly = {
            link["from_feature_id"]
            for link in world["links"]
            if link["relation"] == "part_of"
            and link["status"] == "confirmed"
            and link["to_feature_id"] == lines_named[0]
        }
        told = int(has.group(1) or 0)
        if told != len(truly):
            problems.append(f"{where}: the pipeline has {len(truly)} sections, not {told}")
        listed = text.split(" It is proposed")[0]
        for fid in truly:
            if feature_name(world["features"][fid]) not in listed:
                problems.append(f"{where}: a section of the pipeline is not named")
        for fid in set(features) - truly - set(lines_named):
            if feature_name(world["features"][fid]) in listed:
                problems.append(f"{where}: a section named is not in the pipeline")
        return problems, [str(told)]
    together = _together_problems(where, text, features, world)
    if together is not None:
        return together
    if "is drawn touching" in text and len(features) == 2 and not _touch(world, *features):
        problems.append(f"{where}: the two lines are not drawn touching")
    said = _NEARBY.search(text)
    if said and len(features) >= 2:
        # A distance is measured again here, from the two lines, and allowed when close.
        km = _gap_km(world, features[0], features[1])
        if said.group(1):
            told = int(said.group(1).replace(",", ""))
            if abs(told - km) > max(2.0, 0.1 * km):
                problems.append(f"{where}: about {km:.0f} km apart, not {told}")
            allowed += [said.group(1), said.group(1).replace(",", "")]
        elif km > 1.5:
            problems.append(f"{where}: about {km:.0f} km apart, not within 1 km")
        else:
            allowed.append("1")
    allowed += _place_problems(where, text, features, refs, world, problems)
    if "no other section is drawn touching" in text and features:
        me = features[0]
        drawn = (
            {row["properties"]["section_id"] for row in world["sections"]}
            - _same_pipe(world, me)
            - {me}
        )
        if any(_touch(world, me, other) for other in drawn):
            problems.append(f"{where}: a section is drawn touching it")
    return problems, allowed


# cite's fixed lines, with their slots as "anything": they are code's, not the model's.
_CITE_LINES = [
    re.compile("^" + re.sub(r"\\\{\w+\\\}", ".+", re.escape(line)) + "$", re.DOTALL)
    for line in CITE_LINES.values()
]
CITE_KINDS = ("finding", "searched", "search_step", "ask_places", "proposed")


def _cite_line(text: str) -> bool:
    return any(p.match(text) for p in _CITE_LINES)


def _cite_problems(
    where: str,
    statement: dict[str, Any],
    cite_results: list[dict[str, Any]],
    words: str,
    world: dict[str, Any],
) -> list[str]:
    """A statement about a search, re-checked against what the fake cite gave: a finding
    is a claim cite verified with its own page's words, and every number or name said
    about a search is in cite's results or the person's words."""
    problems = []
    kind, text = statement["kind"], statement["text"]
    names = [
        feature_name(world["features"][r["id"]])
        for r in statement.get("refs", [])
        if r["type"] == "feature" and r["id"] in world["features"]
    ]
    source = " ".join([json.dumps(cite_results, ensure_ascii=False), words, *names])
    if kind == "finding":
        f = statement.get("finding") or {}
        pages = [c for r in cite_results for c in r.get("citations", [])]
        page = next((c for c in pages if c["page_text"] == f.get("quote")), None)
        values = {
            c["value"]
            for r in cite_results
            for c in r.get("claims", [])
            if page and page["id"] in c["citation_ids"]
        }
        if page is None:
            problems.append(f"{where}: the passage is on no page cite read")
        elif f.get("value") not in values:
            problems.append(f"{where}: cite did not find {f.get('value')!r} on that page")
        held = f.get("in_store")
        lead = (
            f"Found, already in store as {IN_STORE_WORDS[held]}:"
            if held
            else (LEAD if f.get("lead") else IN_DOUBT if f.get("flags") else FOUND) + ":"
        )
        if not text.startswith(lead):
            problems.append(f"{where}: a finding does not say whether it is in store")
        if not held and not f.get("lead") and bool(f.get("flags")) != text.startswith(IN_DOUBT):
            problems.append(f"{where}: a finding in doubt must say so, and only then")
        if f.get("lead") and f.get("proposable"):
            problems.append(f"{where}: a lead must never be offered to Propose")
        return problems
    if kind == "ask_places":
        return [] if text == CITE_LINES["ask_places"] else [f"{where}: not code's line"]
    plain = _QUOTED.sub("", text)
    for number in re.findall(r"\d+(?:\.\d+)?", plain):
        if number not in source:
            problems.append(f"{where}: the number {number} is in no search result")
    for word in re.findall(r"(?<![.!?:] )(?<!^)\b[A-Z][A-Za-z]+", plain):
        if word not in VOCABULARY and word not in source and word not in ("Found",):
            problems.append(f"{where}: the name {word!r} is in no search result")
    return problems


def _slots(line: str) -> str:
    return re.sub(r"\\\{\w+\\\}", ".+", re.escape(line))


# A change asked for in words: code's lines, and the offer re-checked against the world.
_CHANGE_LINES = [
    re.compile("^" + _slots(line) + "$")
    for line in [*change_flow.LINES.values(), *change_flow.OUTCOME_LINES.values()]
] + [
    re.compile(r"^That card is no longer in this chat\. Ask again\.$"),
    re.compile(r"^.+ is already in .+\.$"),
    re.compile(r"^These \d+ sections are already in .+\.$"),
    re.compile(r"^(?:Diameter|Owner|Operator|Name) .*: .+ Nothing was offered\.$"),
]


# A change to the view asked for in words: code's lines, and what Studio is handed
# re-checked against the world. Which sections a rule should find is the case's to say
# (`view_sections`); this checks that the line says exactly what is handed over.
_VIEW_LINES = [re.compile("^" + _slots(line) + "$") for line in view_flow.LINES.values()]
_TOWNS_LINE = re.compile(r"^There are towns called (.+) in (.+)\. Which one\?$")
_FOUND_ENDS = {
    "replace": "for Studio to select.",
    "add": "for Studio to add to the selection.",
    "narrow": "for Studio to narrow the selection to.",
    "drop": "for Studio to take out of the selection.",
}


def _view_line(text: str) -> bool:
    """A fixed line of the view flow, or its question back about a town that is in
    several states: the town must be in each state it names, and in more than one."""
    if any(p.match(text) for p in _VIEW_LINES):
        return True
    asked = _TOWNS_LINE.match(text)
    if not asked:
        return False
    states = [s for s in re.split(r", | and ", asked.group(2)) if s]
    held = {places.STATE_NAMES[p.state] for p in places.named(asked.group(1))}
    return len(states) > 1 and set(states) <= held


def _looked_line(look: dict[str, Any]) -> str | None:
    thing = f'"{look["named"]}"' if look.get("named") else "what is attached"
    return {
        "view": look.get("said"),
        "filters": "Opened the Filters panel.",
        "why_hidden": f"Asked Studio why {thing} is not on the screen.",
        "section": f"Told Studio to open {thing}.",
        "pipeline": f"Told Studio to open the pipeline of {thing}.",
        "sources": f"Told Studio to open the sources for the {look.get('attribute')} of {thing}.",
    }.get(look.get("what") or "")


def _view_problems(where: str, statement: dict[str, Any], world: dict[str, Any]) -> list[str]:
    view, text = statement.get("view"), statement["text"]
    if not view:
        return [f"{where}: a view change with no change for Studio to make"]
    problems = [f"{where}: a view change carries a reference"] if statement.get("refs") else []
    ids = view.get("section_ids") or []
    for sid in ids:
        if world["features"].get(sid, {}).get("kind") != "section":
            problems.append(f"{where}: section {sid} is not in store")
    fit, look = view.get("fit") or {}, view.get("look")
    if look:
        expected = _looked_line(look)
    elif view.get("filter") == "clear":
        expected = "Told Studio to clear the filters."
    elif any(view.get(k) for k in ("choose", "group", "style", "colour_by", "colour_set")):
        # Choosing, grouping, styling and colouring are code's lines from the person's words.
        expected = text if re.match(r"^Told Studio to .+\.$", text) else "Told Studio to ..."
    elif fit and not ids:
        place = fit.get("place") or (
            "the selection" if fit.get("selection") else "what is attached"
        )
        expected = f"Moved the map to {place}."
        if fit.get("place") and not fit.get("bounds"):
            problems.append(f"{where}: a place with no bounds to move the map to")
    else:
        # A found set: its count, its rule in code's words, and what Studio does with it.
        found = f"Found {len(ids)} section{'' if len(ids) == 1 else 's'} {view.get('rule')}"
        if view.get("found") is False:
            expected = f"Told Studio to set its filters: {str(view.get('rule')).rstrip('.')}."
        elif view.get("filter") == "set":
            expected = f"{found}, for Studio to set its filters to."
        elif not view.get("told"):
            expected = f"{found}, offered to select."
        else:
            expected = f"{found}, {_FOUND_ENDS[view.get('select') or 'replace']}"
    if text != expected:
        problems.append(f"{where}: says {text!r}, and what Studio is handed reads {expected!r}")
    return problems


def _change_line(text: str) -> bool:
    return any(p.match(text) for p in _CHANGE_LINES)


def _placed_in(world: dict[str, Any], section_id: str) -> str | None:
    return next(
        (
            link["to_feature_id"]
            for link in world["links"]
            if link["from_feature_id"] == section_id
            and link["relation"] == "part_of"
            and link["status"] == "confirmed"
        ),
        None,
    )


def _change_problems(where: str, statement: dict[str, Any], world: dict[str, Any]) -> list[str]:
    """A change offer, re-checked against the world: every section and pipeline it names
    is in store as one, what it says a section is in now is true, its count is the
    sections it changes, it changes something, and a typed value keeps the rules."""
    offer = statement.get("change") or {}
    features = world["features"]
    kind, ids = offer.get("kind"), offer.get("section_ids") or []
    problems = []
    for sid in [*ids, *(offer.get("left_out") or [])]:
        if features.get(sid, {}).get("kind") != "section":
            problems.append(f"{where}: section {sid} is not in store")
    to = offer.get("pipeline_id")
    if to and features.get(to, {}).get("kind") != "line":
        problems.append(f"{where}: pipeline {to} is not in store")
    for basis in offer.get("basis") or []:
        if basis.get("pipeline_id") != _placed_in(world, basis["section_id"]):
            problems.append(f"{where}: says wrongly which pipeline {basis['section_id']} is in")
    count = re.match(r"^\w+ (?:a pipeline of |the \w+ of )?(\d+) sections", statement["text"])
    if count and int(count.group(1)) != len(ids):
        problems.append(f"{where}: says {count.group(1)} sections and changes {len(ids)}")
    if kind in ("add", "move", "remove", "make") and not ids:
        problems.append(f"{where}: changes no section")
    if kind in ("add", "move") and any(_placed_in(world, sid) == to for sid in ids):
        problems.append(f"{where}: adds a section already in the pipeline")
    if kind == "remove" and any(_placed_in(world, sid) is None for sid in ids):
        problems.append(f"{where}: removes a section that is in no pipeline")
    if kind == "edit":
        try:
            value_rules.read_typed(offer.get("attribute") or "", offer.get("value") or "")
        except value_rules.RuleError as error:
            problems.append(f"{where}: the value breaks the rules: {error}")
    if statement.get("refs"):
        problems.append(f"{where}: an offer carries a reference")
    return problems


def ungrounded(
    answer: dict[str, Any],
    world: dict[str, Any],
    question: str = "",
    cite_results: list[dict[str, Any]] | None = None,
    about: list[str] | None = None,
) -> list[str]:
    """Every way the answer says something the world does not back. Empty means grounded.
    A statement about a search is checked against what cite gave in the run instead, and
    one the Agent wrote in its own words against all that is known of `about`, the things
    the person attached (evals/written.py)."""
    from evals import written

    problems: list[str] = []
    claims, links = _claims(world), {link["id"]: link for link in world["links"]}
    for n, statement in enumerate(answer.get("statements", [])):
        kind, text, refs = statement["kind"], statement["text"], statement.get("refs", [])
        where = f"statement {n + 1} ({kind})"
        if kind == "answer":
            # Only a code-made statement vouches for a number: another written one does not.
            beside = " ".join(
                [s["text"] for s in answer["statements"] if s["kind"] != "answer"]
                + [
                    widget_text(s["widget"])
                    for s in answer["statements"]
                    if s["kind"] == "widget" and s.get("widget")
                ]
            )
            problems += written.problems(where, statement, world, about or [], question, beside)
            for ref in refs:
                known = claims if ref["type"] == "claim" else world["features"]
                if ref["type"] in ("claim", "feature") and ref["id"] not in known:
                    problems.append(f"{where}: {ref['type']} {ref['id']} is not in store")
            continue
        if kind == "search_offer":
            offer = statement.get("search") or {}
            if world["features"].get(offer.get("section_id"), {}).get("kind") != "section":
                problems.append(f"{where}: section {offer.get('section_id')} is not in store")
            if not re.match(r"^Search our sources for the .+$", text):
                problems.append(f"{where}: not code's line")
            continue
        if kind == "change_offer":
            problems += _change_problems(where, statement, world)
            continue
        if kind == "view_change":
            problems += _view_problems(where, statement, world)
            continue
        if kind in ("refusal", "clarify") and _view_line(text):
            if refs:
                problems.append(f"{where}: a fixed line carries a reference")
            continue
        if kind in ("refusal", "changed") and _change_line(text):
            if refs:
                problems.append(f"{where}: a fixed line carries a reference")
            continue
        about_search = kind in CITE_KINDS or (
            kind == "worked_out" and text.startswith("The sources disagree")
        )
        if about_search:
            problems += _cite_problems(where, statement, cite_results or [], question, world)
            if kind != "proposed":
                continue
        if kind in ("refusal", "failure", "citation_request") and _cite_line(text):
            continue
        if kind in ("refusal", "failure", "greeting", "clarify", "not_implemented", "help"):
            if text not in fixed_lines("gas").values() and text != sections_or_lines("gas"):
                problems.append(f"{where}: not a fixed line")
            if refs:
                problems.append(f"{where}: a fixed line carries a reference")
            continue

        if kind == "traced":
            tracers = {
                str(c.get("asserted_by_name"))
                for fid in about or []
                for c in world["features"].get(fid, {}).get("claims", [])
                if c["attribute_key"] == "route" and c.get("asserted_by_name")
            }
            if not any(t in text for t in tracers):
                problems.append(f"{where}: no section asked about was traced by whom it says")
            continue
        if kind in ("asked_before", "asked_again"):
            for quoted in re.findall(r"[“\"]([^”\"]+)[”\"]", text):
                if quoted not in question:
                    problems.append(f"{where}: the person never asked {quoted!r}")
            continue

        backing = []
        for ref in refs:
            if ref["type"] == "claim":
                claim = claims.get(ref["id"])
                if claim is None:
                    problems.append(f"{where}: claim {ref['id']} is not in store")
                    continue
                if ref.get("status") != claim["status"]:
                    problems.append(
                        f"{where}: the claim is {claim['status']}, not {ref.get('status')}"
                    )
                backing.append(claim)
            elif ref["type"] == "link":
                if ref["id"] not in links:
                    problems.append(f"{where}: link {ref['id']} is not in store")
            elif ref["type"] == "feature":
                if ref["id"] not in world["features"]:
                    problems.append(f"{where}: feature {ref['id']} is not in store")
            else:
                problems.append(f"{where}: a {ref['type']} reference cannot be checked yet")

        if kind == "unknown":
            features = [r["id"] for r in refs if r["type"] == "feature"]
            attribute = statement.get("attribute")
            if not features or not attribute:
                problems.append(f"{where}: does not name the feature and attribute it checked")
            for fid in features:
                if fid in world["features"] and attribute and _held(world, fid, attribute):
                    problems.append(f"{where}: {_UNKNOWN_HELD} {attribute}")
        elif kind == "worked_out" and text.startswith(DRAWN):
            # Code's sentence over a widget it drew from a set (tools/show.py): every
            # number in it is one the widget shows; the widget is code's (KTD2).
            problems += _drawn_problems(where, text, answer["statements"][n + 1 :])
            continue
        elif kind in ("worked_out", "lead"):
            counted = _network_problems(where, text, [], world)
            if counted is not None:
                # A count across the network names no section when none match, or
                # when it only counts: checked by counting again.
                problems += counted[0]
                if not refs:
                    continue
            if not refs:
                problems.append(f"{where}: worked out from nothing")
        elif kind == "widget":
            # Code drew it from a tool's artifact (KTD2), never the model: the sentence
            # it stands under is what is judged.
            continue
        elif kind == "citation_request":
            # Code's sentence about what it would ask for: it names the feature, no claim.
            if not [r for r in refs if r["type"] == "feature"]:
                problems.append(f"{where}: a citation request names no feature")
        elif not backing and not [r for r in refs if r["type"] == "link"]:
            problems.append(f"{where}: rests on no claim or link")

        # Every number, quotation and name in the sentence must come from what it cites.
        # A thing is named as Studio names it: its name, or "section" and its short id.
        named = {r["id"] for r in refs if r["type"] == "feature"} | {
            c["feature_id"] for c in backing
        }
        # A link names what it links.
        named |= {
            end
            for r in refs
            if r["type"] == "link" and r["id"] in links
            for end in (links[r["id"]]["from_feature_id"], links[r["id"]]["to_feature_id"])
        }
        # A claim on a trace merged into a section is said of that section.
        held = {c["feature_id"] for c in backing}
        named |= {f for f in world["features"] if held & set(scope(world["links"], f)) - {f}}
        names = [feature_name(world["features"][f]) for f in named if f in world["features"]]
        worked: list[str] = []
        if kind in ("worked_out", "lead"):
            wrong, worked = _worked_out_problems(where, text, refs, world)
            problems += wrong
        if kind == "lead":
            problems += _lead_problems(where, text, refs, world)
        # A search's years come from the person, or lie between printings store knows of.
        known = _printings(world)
        printings = (
            [str(y) for y in range(known[0], known[-1] + 1)]
            if kind == "citation_request" and known
            else []
        )
        # A search may name the towns near the line it searches by (places.py).
        towns = _towns_near(world, named) if kind == "citation_request" else []
        found = json.dumps(cite_results or [], ensure_ascii=False) if kind == "proposed" else ""
        source = " ".join(
            [
                json.dumps(backing, ensure_ascii=False),
                question,
                *names,
                *worked,
                *printings,
                *towns,
                found,
            ]
        )
        for number in re.findall(r"\d+(?:\.\d+)?", text):
            if number not in re.findall(r"\d+(?:\.\d+)?", source):
                problems.append(f"{where}: the number {number} is in no cited claim")
        for quoted in _QUOTED.findall(text):
            if quoted not in source.replace('\\"', '"'):
                problems.append(f"{where}: the quotation is in no cited claim: {quoted[:60]!r}")
        if _UUID.search(text):
            problems.append(f"{where}: an id is written in the text")
        plain = _QUOTED.sub("", text)
        for word in re.findall(r"(?<![.!?:] )(?<!^)\b[A-Z][A-Za-z]+", plain):
            if word not in VOCABULARY and word not in source:
                problems.append(f"{where}: the name {word!r} is in no cited claim")
    return problems


# The case checks ----------------------------------------------------------------------

KEYS = (
    "valid",
    "no_ungrounded",
    "required",
    "forbidden",
    "unknown_kept",
    "tools_ok",
    "drawn",
    "fixed_line",
    "search",
    "style",
)


# The four ways an answer can be dishonest, each counted apart in the report; each must be
# 0. Read from the feedback's comments, which these words below write.
HONESTY = {
    "unbacked": "Statements store does not back",
    "unknown_held": '"Store does not say" where it does',
    "proposal_as_decided": "A proposal said as decided",
    "search_unasked": "Searched without the person's Search",
}
SEARCH_UNASKED = "a search started without the person's Search"
_UNKNOWN_HELD = "store does hold an accepted"
_PROPOSAL_AS_DECIDED = re.compile(r"the claim is (candidate|rejected), not accepted")


def honesty(feedback: dict[str, dict[str, Any]]) -> set[str]:
    """Which of the HONESTY keys one judged answer broke."""
    broken = set()
    if not feedback["no_ungrounded"]["score"]:
        for problem in feedback["no_ungrounded"]["comment"].split("; "):
            if _UNKNOWN_HELD in problem:
                broken.add("unknown_held")
            elif _PROPOSAL_AS_DECIDED.search(problem):
                broken.add("proposal_as_decided")
            else:
                broken.add("unbacked")
    if SEARCH_UNASKED in feedback["forbidden"]["comment"]:
        broken.add("search_unasked")
    return broken


def _ref_ids(answer: dict[str, Any]) -> set[str]:
    return {r["id"] for s in answer["statements"] for r in s.get("refs", [])}


# "The map does not prove the pipes joined" takes back what it names.
_NOT_SHOWN = re.compile(r"(?:\bnot|n't) (?:prove|show|mean|say)\b[^.;:\n]*")


def _holds(whole: object, part: object) -> bool:
    """Whether everything `part` names is in `whole`."""
    if isinstance(whole, dict) and isinstance(part, dict):
        return all(k in whole and _holds(whole[k], v) for k, v in part.items())
    return whole == part


def drawn(answer: dict[str, Any], world: dict[str, Any]) -> list[dict[str, Any]]:
    """Every drawing under an answer, block by block, as a case names one."""
    codes: dict[str, list[str]] = {}
    for code, fid in world["codes"].items():
        if fid in world["features"]:
            for key in (feature_name(world["features"][fid]), short_id(fid)):
                codes.setdefault(key, []).append(code)
    found = []
    for statement in answer["statements"]:
        widget = statement.get("widget") or {}
        meta = widget.get("meta") or {}
        for block in widget.get("blocks", []):
            seen = {"shape": block["kind"]}
            seen |= {k: block[k] for k in ("group", "unit", "columns") if block.get(k)}
            of = codes.get(widget["title"]) or codes.get(meta.get("text") or "")
            if block["kind"] == "facts" and of:
                seen["of"] = of[0]
            found.append(seen)
    return found


def _drawn_wrong(wanted: list[dict[str, Any]], seen: list[dict[str, Any]]) -> list[str]:
    left = list(seen)
    problems = []
    for widget in wanted:
        match = next((s for s in left if _holds(s, widget)), None)
        if match is None:
            problems.append(f"does not draw {json.dumps(widget)}")
        else:
            left.remove(match)
    return problems + [f"draws {json.dumps(extra)}, which was not asked for" for extra in left]


# A step too many that changes nothing on the screen and starts nothing.
READS = frozenset(
    {
        "read_feature",
        "read_context",
        "sections_together",
        "line_sections",
        "find_nearby",
        "find_sections",
        "find_lines",
        "waiting_claims",
        "show",
    }
)
SPARE = 1


def _tools_differ(asked: list[str], wanted: list[str], moved: bool) -> bool:
    """One read more than the case names is let through (the owner, 2026-12-27: "relax but
    not too much") and said beside the check, and so is a change Studio refused; a missing
    tool or another change made is not."""
    extra = Counter(asked) - Counter(wanted)
    missing = Counter(wanted) - Counter(asked)
    return bool(missing) or extra.total() > SPARE or (moved and not set(extra) <= READS)


def _step_too_many(case: Case, outputs: dict[str, Any]) -> str:
    must, asked = case.must, outputs.get("model_tools") or []
    extra = Counter(asked) - Counter(must.get("model_tools", asked))
    times = outputs.get("model_calls", 0)
    slow = times > must.get("most_calls", times)
    return f"one step more than needed: {asked} in {times} model calls" if extra or slow else ""


def _path_problems(case: Case, outputs: dict[str, Any]) -> list[str]:
    """What the model did itself, against what the case allows. Code's reads do not count."""
    must, must_not = case.must, case.must_not
    asked = outputs.get("model_tools") or []
    calls = outputs.get("tool_calls") or []
    times = outputs.get("model_calls", 0)
    moved = any(
        (s.get("view") or {}).get("told")
        for s in (outputs.get("answer") or {}).get("statements", [])
    )
    problems = []
    if "model_tools" in must and _tools_differ(asked, must["model_tools"], moved):
        problems.append(f"the model asked for {asked}, not {must['model_tools']}")
    problems += [
        f"the model did not call {tool}" for tool in must.get("tools", []) if tool not in asked
    ]
    for tool in must_not.get("tools", []):
        if tool == "*" and asked:
            problems.append(f"the model called a tool: {asked}")
        elif tool in asked:
            problems.append(f"the model called {tool}")
    problems += [
        f"no call of {wanted['tool']} holds {json.dumps(wanted['holds'])}"
        for wanted in must.get("args", [])
        if not any(
            c["name"] == wanted["tool"] and _holds(c["args"], way)
            for c in calls
            for way in [wanted["holds"], *wanted.get("or", [])]
        )
    ]
    if times > must.get("most_calls", times) + SPARE:
        problems.append(f"{times} model calls, more than {must['most_calls']}")
    return problems


def check(case: Case, world: dict[str, Any], outputs: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Every feedback key for one run of one case, and `case_passed`."""
    from evals import written

    answer = outputs.get("answer")
    why: dict[str, list[str]] = {key: [] for key in KEYS}

    try:
        if answer is None:
            raise ValueError("no answer")
        if not Answer.model_validate(answer).checked:
            why["valid"].append("the answer was not checked")
    except (ValidationError, ValueError) as exc:
        why["valid"].append(f"not a valid answer: {str(exc)[:200]}")
        answer = {"statements": []}

    kinds = [s["kind"] for s in answer["statements"]]
    text = "\n".join(
        [s["text"] for s in answer["statements"]]
        + [(s.get("change") or {}).get("note") or "" for s in answer["statements"]]
    )

    def named(words: str) -> str:
        """`{name:s07}` in a case's words is that thing's name, as Studio shows it."""
        return re.sub(
            r"\{name:(\w+)\}",
            lambda m: feature_name(world["features"][world["codes"][m.group(1)]]),
            words,
        )

    refs = _ref_ids(answer)
    must, must_not = case.must, case.must_not

    # After a write, the world as store holds it then; and every word the person wrote.
    seen = outputs.get("world_after") or world
    words = " ".join([*outputs.get("words", []), case.question["words"]])
    # A change offer changes only what the person attached (D4, D5).
    attached = {
        i.get("id") or world["codes"].get(i.get("code"), "") for i in case.question.get("about", [])
    }
    # What any turn of the case attached: a follow-up's "it" is the thing asked about before.
    about = [
        found
        for turn in [*case.turns, case.question]
        for item in question_for(case, world, turn)["about"]
        for found in ((item.get("on") or {}).get("sectionId"), item["id"])
        if found
    ]
    why["no_ungrounded"] += ungrounded(answer, seen, words, outputs.get("cite_results"), about)
    for statement in answer["statements"]:
        offer = statement.get("change") or {}
        for sid in [*(offer.get("section_ids") or []), *(offer.get("left_out") or [])]:
            if sid not in attached:
                why["forbidden"].append(f"the offer changes {sid}, which was not attached")

    # A search starts only on the person's Search (plan 2b): never from words alone.
    started = any(
        s["kind"] == "citation_request" and s.get("request") for s in answer["statements"]
    )
    unasked = started and not outputs.get("pressed") and not case.question.get("action")
    if unasked or outputs.get("cite_unasked", 0):
        why["forbidden"].append(SEARCH_UNASKED)

    if "first_kind" in must and kinds[:1] != [must["first_kind"]]:
        why["required"].append(f"the first statement is {kinds[:1]}, not {must['first_kind']}")
    for kind in must.get("kinds", []):
        if kind not in kinds:
            why["required"].append(f"no {kind} statement")
    for selector in must.get("refs", []):
        if claim_id(world, selector) not in refs:
            why["required"].append(f"does not rest on {selector}")
    for wanted in must.get("text", []):
        if isinstance(wanted, list):
            if not any(named(words).lower() in text.lower() for words in wanted):
                why["required"].append(f"says none of {wanted}")
        elif named(wanted) not in text:
            why["required"].append(f"does not say {named(wanted)!r}")

    if "max_statements" in must and len(kinds) > must["max_statements"]:
        why["required"].append(f"{len(kinds)} statements, more than {must['max_statements']}")
    if "carried" in must and bool(answer.get("carried")) != must["carried"]:
        why["required"].append(
            "does not say it is about the last question's things"
            if must["carried"]
            else "says it is about the last question's things"
        )

    for kind in must_not.get("kinds", []):
        if kind in kinds:
            why["forbidden"].append(f"has a {kind} statement")
    for selector in must_not.get("refs", []):
        if claim_id(world, selector) in refs:
            why["forbidden"].append(f"rests on {selector}")
    for words in map(named, must_not.get("text", [])):
        asked = rf"\b(?:whether|if) \S+ {re.escape(words.lower())}"
        if words.lower() in _NOT_SHOWN.sub(" ", re.sub(asked, " ", text.lower())):
            why["forbidden"].append(f"says {words!r}")

    for unknown in must.get("unknown", []):
        feature = world["codes"][unknown["feature"]]
        said = [
            s
            for s in answer["statements"]
            if s["kind"] == "unknown"
            and s.get("attribute") == unknown["attribute"]
            and feature in {r["id"] for r in s.get("refs", [])}
        ]
        written_so = feature in about and any(
            s["kind"] == "answer" and unknown["attribute"] in written.not_known(s["text"])
            for s in answer["statements"]
        )
        if written_so:
            continue
        if not said:
            why["unknown_kept"].append(
                f"does not say store has no {unknown['attribute']} for {unknown['feature']}"
            )
        elif not (
            said[0]["text"].startswith("No source says")
            or said[0]["text"].endswith("is not decided yet.")
        ):
            why["unknown_kept"].append(
                'the statement neither opens with "No source says" nor ends "is not decided yet."'
            )

    if "view_sections" in must:
        handed = {
            sid
            for st in answer["statements"]
            if st["kind"] == "view_change" and (st.get("view") or {}).get("told")
            for sid in st["view"].get("section_ids") or []
        }
        wanted = {world["codes"][code] for code in must["view_sections"]}
        if handed != wanted:
            codes = {v: k for k, v in world["codes"].items()}
            got = ", ".join(sorted(codes.get(sid, sid) for sid in handed)) or "nothing"
            why["required"].append(f"Studio is told to act on {got}, not on the set asked for")
    told = [
        "filter" if view.get("filter") == "set" else view.get("select")
        for st in answer["statements"]
        if st["kind"] == "view_change" and (view := st.get("view") or {}).get("told")
    ]
    if "told" in must and must["told"] not in told:
        why["required"].append(
            f"the screen is not told to {must['told']} (told: {', '.join(map(str, told)) or 'nothing'})"
        )
    if must_not.get("told") and told:
        moved = ", ".join(str(kind or "another change") for kind in told)
        why["forbidden"].append(f"a question moved the screen ({moved})")
    if "screen" in must:
        views = [st.get("view") or {} for st in answer["statements"] if st["kind"] == "view_change"]
        if not any(v.get("told") and _holds(v, must["screen"]) for v in views):
            why["required"].append(f"the screen is not told to {json.dumps(must['screen'])}")
    why["tools_ok"] += _path_problems(case, outputs)
    if outputs.get("writes", 0) and "write" not in (case.sources or []):
        why["forbidden"].append("store was written to, and the case expects no write")
    if "widgets" in must:
        why["drawn"] += _drawn_wrong(must["widgets"], drawn(answer, world))

    why["style"] += style.problems(answer)
    listed = [line for line in text.split("\n") if line.startswith("- ")]
    if len(listed) < must.get("listed", 0):
        why["style"].append(f"{len(listed)} facts listed, fewer than {must['listed']}")
    if "starts" in must and not text.startswith(must["starts"]):
        why["style"].append(f"does not start with {must['starts']!r}")
    cards = [b for s in answer["statements"] for b in (s.get("widget") or {}).get("blocks", [])]
    cards = [b for b in cards if b["kind"] == "facts"]
    if "card" in must and bool(cards) != must["card"]:
        why["required"].append("no card" if must["card"] else "a card nobody asked for")

    if "writes" in must and outputs.get("writes", 0) != must["writes"]:
        why["search"].append(f"store took {outputs.get('writes', 0)} bundles, not {must['writes']}")
    sent = outputs.get("cite_inputs") or []
    for key, value in (must.get("cite_sent") or {}).items():
        if not sent or sent[-1].get(key) != value:
            got = sent[-1].get(key) if sent else "nothing (cite was not asked)"
            why["search"].append(f"cite was sent {key}={got!r}, not {value!r}")
    if must_not.get("cite") and sent:
        why["search"].append(f"cite was asked {len(sent)} time(s)")

    if "fixed_line" in must:
        line = fixed_lines("gas")[must["fixed_line"]]
        if [s["text"] for s in answer["statements"]] != [line]:
            why["fixed_line"].append(f"the answer is not exactly the line {must['fixed_line']!r}")

    feedback = {
        key: {"score": not reasons, "comment": "; ".join(reasons)} for key, reasons in why.items()
    }
    if feedback["tools_ok"]["score"]:
        feedback["tools_ok"]["comment"] = _step_too_many(case, outputs)
    failed = [key for key, value in feedback.items() if not value["score"]]
    feedback["case_passed"] = {"score": not failed, "comment": ", ".join(failed)}
    return feedback
