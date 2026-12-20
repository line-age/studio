"""Leads: where to look next, found by code by fixed rules over a section's context.

A lead is not a claim. It is never written to store. Its kind says so ("Lead, not in
store" in Studio and in plain text); each names its rule, rests on and rests on things store holds
(a claim, a link, a printing), never on the model's own knowledge, a basemap label, a
name that looks alike, a line's shape or a guessed build date. More independent backing
ranks a lead higher: the number of distinct sources behind the same value. No scores.

The rules (origin R7):
1. neighbour_source: a neighbour's claim is cited to a source and page; look there.
2. neighbour_owner: a neighbour's owner or operator is worth checking here. Not diameter.
3. pipeline_claims: its pipeline's own owner or operator.
4. edition_window: the years between an earlier printing it is not traced on and the
   first it is traced on, as when to search. Never a build date.
5. proposed_link: what confirming a proposed same_as would carry over. Store counts a
   trace's claims as the section's only through same_as (or a split); a proposed
   overlaps carries no claims, and its end is the editions' to say (context.py).
6. rejected_value: a value ruled out for it, so it is not proposed again. A value ruled
   out is never offered by another rule.
7. conflict: accepted claims that disagree for years known to overlap; to resolve, not
   to pick.
8. pipeline_candidate: for a section in no pipeline, a pipeline it may belong to: one a
   section drawn touching it is confirmed in, one a proposed other trace of it is
   confirmed in, ranked by how many such reasons, the same owner among them. Never one it
   was rejected from. A person decides (plan 2026-12-06-003, phase 2).

A claim that cannot be put into words gives no lead; it never fails the rest.
"""

import itertools
import math
import re
from collections.abc import Callable
from typing import Any

from src.answer.render import (
    Unfillable,
    feature_name,
    one_full_stop,
    period_words,
    source_of,
    value_words,
)
from src.answer.schemas import Lead
from src.clients.store_client import objects_in
from src.clients.value_rules import fixed_for_life, in_base_unit, stated_facts
from src.json_types import Json
from src.worked_out.context import Editions, first_shown

# A neighbour's or pipeline's value worth checking here. Never diameter: pipe size
# changes from one section to the next.
CARRIED = ("owner", "operator")
RULE_ORDER = (
    "neighbour_source",
    "neighbour_owner",
    "pipeline_claims",
    "proposed_link",
    "edition_window",
    "rejected_value",
    "conflict",
    "pipeline_candidate",
)
_YEAR = re.compile(r"\d{4}")


def _accepted(features: list[Json], attribute: str) -> list[Json]:
    return [
        c
        for f in features
        for c in objects_in(f, "claims")
        if c["attribute_key"] == attribute and c["status"] == "accepted"
    ]


def _cited_page(claim: Json) -> tuple[str, str] | None:
    """A text that states the claim, with where in it: (title, locator)."""
    for citation in objects_in(claim, "citations"):
        if (
            citation.get("role") == "states"
            and citation.get("source_title")
            and citation.get("locator")
        ):
            return str(citation["source_title"]), str(citation["locator"])
    return None


def _source_key(claim: Json) -> str:
    """What makes two claims' backing the same: the same source and page."""
    for citation in objects_in(claim, "citations"):
        source = citation.get("source_id") or citation.get("source_title")
        if source:
            return f"{source}|{citation.get('locator') or ''}"
    return f"claim|{claim['id']}"


def _years(claim: Json) -> tuple[int | None, int | None]:
    """The first and last year a claim may hold, from its bounds or its EDTF; None where
    the record does not say."""

    def year(text: object) -> int | None:
        found = _YEAR.search(str(text or ""))
        return int(found.group()) if found else None

    start = year(claim.get("start_earliest")) or year(claim.get("start_latest"))
    end = year(claim.get("end_latest")) or year(claim.get("end_earliest"))
    edtf = str(claim.get("valid_edtf") or "")
    if "/" in edtf:
        first, _, last = edtf.partition("/")
        start = start or year(first)
        end = end or year(last)
    elif edtf:
        start = start or year(edtf)
        end = end or year(edtf)
    return start, end


def _size(attribute: str, claim: Json) -> float | None:
    """A claim's size in its attribute's base unit; None with no unit store converts."""
    num = claim.get("value_num")
    return None if num is None else in_base_unit(attribute, num, claim.get("value_unit"))


def _same_years(a: Json, b: Json) -> bool:
    """Do two claims hold for years known to overlap? Unknown ends are left open; with
    no year at all on either, it is not known, so not said."""
    (a0, a1), (b0, b1) = _years(a), _years(b)
    lo_a, lo_b = a0 or a1, b0 or b1
    # A claim with no year at all: whether it overlaps is not known, so not said.
    if lo_a is None or lo_b is None:
        return False
    return lo_a <= (b1 or math.inf) and lo_b <= (a1 or math.inf)


def find_leads(
    feature: Json,
    merged: list[Json],
    neighbours: list[Json],
    pipelines: list[Json],
    twins: list[tuple[Json, Json]],
    editions: Editions,
    handle: Callable[[], str],
    their_lines: dict[str, Json] | None = None,
) -> list[Lead]:
    """Every lead the rules find for a section, best backed first.

    `merged` are traces store counts as the section's own; `twins` are (proposed
    same_as link, the other trace) pairs, whichever end the section is; `their_lines`
    the pipelines, by id, that those neighbours and twins are confirmed in.
    """
    me = feature_name(feature)
    own = [feature, *merged]
    asked_for = stated_facts(feature.get("network"))
    holds = {a for a in asked_for if _accepted(own, a)}
    ruled_out = {
        (c["attribute_key"], value_words(c))
        for f in own
        for c in objects_in(f, "claims")
        if c["status"] == "rejected" and _has_words(c)
    }
    found: list[Json] = []

    claims_by_id = {
        c["id"]: c
        for f in (*own, *neighbours, *pipelines, *(t for _, t in twins))
        for c in objects_in(f, "claims")
    }

    def lead(rule: str, text: str, attribute: str | None, rests_on: list[str], **more: Any):
        cited = next((claims_by_id[i] for i in rests_on if i in claims_by_id), None)
        found.append(
            {
                "rule": rule,
                "text": one_full_stop(text),
                "attribute": attribute,
                "rests_on": [feature["id"], *rests_on],
                "source": source_of(cited) if cited else None,
                **more,
            }
        )

    def offered(claim: Json) -> tuple[str, str] | None:
        """The (attribute, value) a claim would offer here, unless it was ruled out."""
        value = (claim["attribute_key"], value_words(claim))
        return None if value in ruled_out else value

    def each(claims: list[Json]):
        for claim in claims:
            try:
                yield claim, offered(claim), period_words(claim)
            except Unfillable:
                continue  # no words for it: no lead, and the rest go on

    # 1 and 2: what the sections drawn touching it hold.
    for other in neighbours:
        them = feature_name(other)
        for attribute in asked_for:
            if attribute in holds:
                continue
            for claim, value, period in each(_accepted([other], attribute)):
                page = _cited_page(claim)
                if page:
                    lead(
                        "neighbour_source",
                        f"{page[0]}, {page[1]} names the {attribute} of {them}, drawn "
                        f"touching {me}. The same page may name {me}'s {attribute} too.",
                        attribute,
                        [claim["id"]],
                        page=page,
                    )
                if attribute in CARRIED and value:
                    lead(
                        "neighbour_owner",
                        f"{them}, drawn touching {me}, has the {attribute} {value[1]}, "
                        f"{period}. Worth checking whether that holds for {me}.",
                        attribute,
                        [claim["id"]],
                        value=value,
                        sources={_source_key(claim)},
                    )

    # 3: its pipeline's own owner or operator.
    for line in pipelines:
        name = feature_name(line)
        for attribute in CARRIED:
            if attribute in holds:
                continue
            for claim, value, period in each(_accepted([line], attribute)):
                if value:
                    lead(
                        "pipeline_claims",
                        f"The pipeline {me} is part of, {name}, has the {attribute} "
                        f"{value[1]}, {period}. Worth checking whether that holds for {me} "
                        "itself.",
                        attribute,
                        [claim["id"]],
                        value=value,
                        sources={_source_key(claim)},
                    )

    # 5: what confirming a proposed same_as would carry over.
    for link, other in twins:
        them = feature_name(other)
        for attribute in asked_for:
            if attribute in holds:
                continue
            for claim, value, _period in each(_accepted([other], attribute)):
                if value:
                    lead(
                        "proposed_link",
                        f"It is proposed, not decided, that {them} is another trace of the "
                        f"same pipe as {me}. If someone confirms it, {me} takes its "
                        f"{attribute}, {value[1]}.",
                        attribute,
                        [link["id"], claim["id"]],
                        value=value,
                        sources={_source_key(claim)},
                    )

    # 4: when to search, from the earliest printing the section or a trace merged into
    # it is traced on.
    shown = [s for f in own if (s := first_shown(f))]
    if shown and editions.complete:
        year, claim = min(shown, key=lambda pair: pair[0])
        earlier = [y for y in editions.years if y < year]
        if earlier:
            lead(
                "edition_window",
                f"{me} is first shown on the {year} map and is not "
                f"shown on the earlier {earlier[-1]} one, so sources from {earlier[-1]} to "
                f"{year} are where to look for when it first appears. A window to search, "
                "never a build date.",
                None,
                [claim["id"]],
            )

    # 6: values ruled out, so no one proposes them again.
    for f in own:
        for claim in objects_in(f, "claims"):
            if claim["status"] != "rejected" or claim["attribute_key"] not in asked_for:
                continue
            if not _has_words(claim):
                continue
            lead(
                "rejected_value",
                f"{value_words(claim)} was ruled out as the "
                f"{claim['attribute_key']} of {me}. Do not propose it again.",
                claim["attribute_key"],
                [claim["id"]],
            )

    # 7: accepted claims, its own or a merged trace's, that disagree for the same years.
    # A fact a section has one value of for its whole life (diameter) is store's rule
    # instead: two sizes disagree whatever their years, compared in the base unit.
    for attribute in asked_for:
        claims = [c for c in _accepted(own, attribute) if _has_words(c)]
        if fixed_for_life(attribute):
            for a, b in itertools.combinations(claims, 2):
                sizes = [_size(attribute, c) for c in (a, b)]
                if None not in sizes and sizes[0] != sizes[1]:
                    lead(
                        "conflict",
                        f"{me} has two accepted {attribute} values, {value_words(a)} and "
                        f"{value_words(b)}. A section has one size for its whole life. "
                        "To resolve, not to pick.",
                        attribute,
                        [a["id"], b["id"]],
                    )
            continue
        for a, b in itertools.combinations(claims, 2):
            if value_words(a) != value_words(b) and _same_years(a, b):
                lead(
                    "conflict",
                    f"{me} has two accepted {attribute} "
                    f"values for the same years, {value_words(a)} and {value_words(b)}. "
                    "To resolve, not to pick.",
                    attribute,
                    [a["id"], b["id"]],
                )

    # 8: a pipeline it may belong to, when it is in none.
    for line_id, (text, rests_on, reasons) in _pipeline_candidates(
        feature, own, neighbours, twins, their_lines or {}
    ).items():
        lead(
            "pipeline_candidate",
            text,
            None,
            rests_on,
            value=("pipeline", line_id),
            sources=reasons,
        )

    # One lead per thing said: two neighbours citing the same page are one place to look.
    unique: dict[tuple[Any, ...], Json] = {}
    for item in found:
        key = (item["rule"], item.get("page") or item.get("value") or item["text"])
        if key in unique and "value" in item:
            unique[key]["sources"] |= item["sources"]
            unique[key]["rests_on"] += item["rests_on"]  # each id once, below
        unique.setdefault(key, item)

    # Backing: distinct sources behind the same value, across rules. A link is not one.
    backing: dict[tuple[str, str], set[str]] = {}
    for item in unique.values():
        if item.get("value"):
            backing.setdefault(item["value"], set()).update(item["sources"])

    def rank(item: Json) -> tuple[int, int]:
        count = len(backing.get(value, ())) if (value := item.get("value")) else 1
        return -count, RULE_ORDER.index(item["rule"])

    return [
        Lead(
            handle=handle(),
            rule=item["rule"],
            text=item["text"],
            attribute=item["attribute"],
            source=item.get("source"),
            rests_on=list(dict.fromkeys(item["rests_on"])),
            backing=-rank(item)[0],
        )
        for item in sorted(unique.values(), key=rank)
    ]


def confirmed_in(feature: Json) -> list[Json]:
    """The section's confirmed part_of links: the pipelines it is in."""
    return [
        link
        for link in objects_in(feature, "links")
        if link["relation"] == "part_of"
        and link["status"] == "confirmed"
        and link["from_feature_id"] == feature["id"]
    ]


def _pipeline_candidates(
    feature: Json,
    own: list[Json],
    neighbours: list[Json],
    twins: list[tuple[Json, Json]],
    lines: dict[str, Json],
) -> dict[str, tuple[str, list[str], set[str]]]:
    """Rule 8: line id -> (the lead's words, what it rests on, its reasons)."""
    mine = [
        link
        for link in objects_in(feature, "links")
        if link["relation"] == "part_of" and link["from_feature_id"] == feature["id"]
    ]
    # In one already, or proposed for one (link_facts says that): no candidates.
    if any(link["status"] != "rejected" for link in mine):
        return {}
    rejected = {link["to_feature_id"] for link in mine}
    me = feature_name(feature)
    owners = {value_words(c): c for c in _accepted(own, "owner") if _has_words(c)}
    said: dict[str, list[str]] = {}
    rests: dict[str, list[str]] = {}
    reasons: dict[str, set[str]] = {}

    def reason(line_id: str, key: str, words: str, rests_on: list[str]) -> None:
        if line_id in rejected or line_id not in lines:
            return
        said.setdefault(line_id, []).append(words)
        rests.setdefault(line_id, []).extend(rests_on)
        reasons.setdefault(line_id, set()).add(key)

    for other in neighbours:
        for link in confirmed_in(other):
            reason(
                link["to_feature_id"],
                f"touching:{other['id']}",
                f"{feature_name(other)} is drawn touching {me} and is in it",
                [other["id"], link["id"]],
            )
    for twin_link, other in twins:
        for link in confirmed_in(other):
            reason(
                link["to_feature_id"],
                f"twin:{other['id']}",
                f"{feature_name(other)}, proposed as another trace of the same pipe, is in it",
                [twin_link["id"], other["id"], link["id"]],
            )
    for line_id in list(said):
        for claim in _accepted([lines[line_id]], "owner"):
            if _has_words(claim) and value_words(claim) in owners:
                value = value_words(claim)
                reason(
                    line_id,
                    "owner",
                    f"it has the same owner, {value}",
                    [claim["id"], owners[value]["id"]],
                )
                break
    caveat = "Drawn lines touching do not prove the pipes joined; a person decides"
    return {
        line_id: (
            f"{me} may be part of {feature_name(lines[line_id])}: {'; '.join(words)}. {caveat}",
            [line_id, *rests[line_id]],
            reasons[line_id],
        )
        for line_id, words in said.items()
    }


def _has_words(claim: Json) -> bool:
    try:
        value_words(claim)
        return True
    except Unfillable:
        return False
