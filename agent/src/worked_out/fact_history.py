"""Who changed one fact of a section (Figma `128:429`, "Data activity"): what became known
of it, and a known value withdrawn, newest first, then what holds now. A proposal and a
value ruled out before it was known are not in it: they wait, or were never known
(plan 2026-12-18-001, R4). Drawn by code from the
section as store serves it (`GET /features/{id}`): a claim says who asserted it and when,
a review says its verdict and when. The model never writes it.

What store does not keep as a claim is not in it: a filter, a style, a selection. What
the Agent's store client leaves out is not in it either: a person's name and a review's
note, so a person is "A person" and a rejection gives no reason. A source added to a
claim later has no time on store's main branch, so it is counted, never dated."""

import datetime as dt
import hashlib
import json
from dataclasses import dataclass
from typing import Literal

from src.answer.render import Unfillable, feature_name, value_words
from src.answer.widgets import (
    CountMeta,
    Holds,
    TimelineBlock,
    TimelineEntry,
    WidgetAction,
    WidgetSpec,
)
from src.clients.store_client import objects_in
from src.json_types import Json
from src.worked_out import facts

# The facts a person asks the history of, by the words that name them.
LABELS = {"owner": "Owner", "operator": "Operator", "diameter": "Diameter", "name": "Name"}
# The most changes drawn; the rest are in Studio's History.
ENTRIES = 6
# A source a person typed in Studio: the value has no source.
BY_HAND = "Studio edit"
# The Agent writes what cite found under cite's own name (`cite@<version>`; the invented
# world's is `example-cite@0.1`).
CITE = "cite"
PERSON = "A person"
AGENT = "The Agent"

Did = Literal["accepted", "rejected", "set", "replaced"]


@dataclass(frozen=True)
class _Change:
    at: str
    # A review of a claim comes after the claim when both have the same time.
    rank: int
    entry: TimelineEntry


def _plural(n: int, word: str) -> str:
    return f"{n} {word}{'' if n == 1 else 's'}"


def _value(key: str, claim: Json) -> str | None:
    read = facts.stated(key, claim)
    if read is not None:
        return read.value
    try:
        return value_words(claim)
    except Unfillable:  # a value that is not words (a route) is not drawn
        return None


def _by_cite(claim: Json) -> bool:
    name = str(claim.get("asserted_by_name") or "")
    return claim.get("asserted_by_kind") == "pipeline" and name.split("@")[0].endswith(CITE)


def _asserter(claim: Json) -> str:
    """Who asserted a claim: the Agent for what cite found, a tool by its name, and a
    person only as "A person" (the Agent never reads people's names)."""
    if claim.get("asserted_by_kind") != "pipeline":
        return PERSON
    if _by_cite(claim):
        return AGENT
    name = str(claim.get("asserted_by_name") or "")
    return name.split("@")[0] or "A tool"


def _backing(claim: Json) -> str:
    """What stands behind a value: cite's finding, a value typed by hand, or its sources."""
    if _by_cite(claim):
        return "found by cite"
    sources = {
        str(c.get("source_id") or c.get("source_title"))
        for c in objects_in(claim, "citations")
        if c.get("source_title") != BY_HAND
    }
    if not sources:
        return "by hand"
    return _plural(len(sources), "source")


def _found(claim: Json) -> str:
    """Who found a value a person accepted, and when: "found by cite, 13 Dec 2026", or a
    tool's name and its sources."""
    made = claim.get("created_at")
    since = f", {_day(made)}" if isinstance(made, str) and made else ""
    if _by_cite(claim):
        return f"found by cite{since}"
    return f"found by {_asserter(claim)}{since} · {_backing(claim)}"


def _day(at: str) -> str:
    """The day a change was made, for a reader with no clock of their own: "14 Dec 2026"."""
    try:
        when = dt.datetime.fromisoformat(at)
    except ValueError:
        return at
    return f"{when.day} {when:%b %Y}"


def _changes(key: str, claims: list[Json]) -> list[_Change]:
    """What became known, as Studio's History tells it: a value a person set, a find a
    person accepted (once, at the accept, with who found it and when) and a correction.
    A proposal still waiting and a value ruled out never became known: neither is told."""
    by_id = {str(c.get("id")): c for c in claims}
    replacements = {
        str(r.get("replaced_by_claim_id"))
        for c in claims
        for r in objects_in(c, "reviews")
        if r.get("replaced_by_claim_id")
    }
    out: list[_Change] = []

    def add(at: object, rank: int, who: str, did: Did, what: str) -> None:
        if isinstance(at, str) and at:
            entry = TimelineEntry(who=who, did=did, what=what, when=_day(at), at=at)
            out.append(_Change(at, rank, entry))

    for claim in claims:
        value = _value(key, claim)
        if value is None:
            continue
        reviews = objects_in(claim, "reviews")
        accepts = [r for r in reviews if r.get("verdict") == "accept"]
        corrected = [r for r in reviews if r.get("verdict") == "correct"]
        # A person's own value is known as it is written; a tool's only once accepted.
        own = claim.get("asserted_by_kind") != "pipeline"
        known = bool(accepts) or (own and (claim.get("status") == "accepted" or corrected))
        if accepts:
            add(accepts[-1].get("created_at"), 1, PERSON, "accepted", f"{value} · {_found(claim)}")
        elif known and str(claim.get("id")) not in replacements:
            # A value a person put in place of another is told by the review that
            # replaced it.
            add(claim.get("created_at"), 0, _asserter(claim), "set", f"{value} · {_backing(claim)}")
        for review in reviews:
            verdict = review.get("verdict")
            if verdict == "reject" and known:
                # A value once known and withdrawn later: that is a change too.
                add(review.get("created_at"), 2, PERSON, "rejected", value)
            elif verdict == "correct":
                new = by_id.get(str(review.get("replaced_by_claim_id")))
                instead = _value(key, new) if new is not None else None
                if known:
                    add(
                        review.get("created_at"),
                        1,
                        PERSON,
                        "replaced",
                        f"{value} with {instead}" if instead else value,
                    )
                elif instead and new is not None:
                    # A proposal a person corrected was never known: their value is.
                    add(review.get("created_at"), 1, PERSON, "set", f"{instead} · {_backing(new)}")
    return sorted(out, key=lambda c: (c.at, c.rank), reverse=True)


def _holds(key: str, claims: list[Json]) -> Holds:
    """What the row shows now: the accepted, cited value; else the latest proposal, said
    as proposed; else Unknown."""
    accepted = [
        s
        for c in claims
        if c.get("status") == "accepted"
        and objects_in(c, "citations")
        and (s := facts.stated(key, c)) is not None
    ]
    held = facts.holding(key, accepted)
    if held:
        return Holds(value=", ".join(dict.fromkeys(s.value for s in held)), cited=True)
    waiting = sorted(
        (c for c in claims if c.get("status") == "candidate"),
        key=lambda c: str(c.get("created_at") or ""),
        reverse=True,
    )
    for claim in waiting:
        value = _value(key, claim)
        if value is not None:
            return Holds(value=value, cited=False)
    return Holds(value=None, cited=False)


def fact_history(features: list[Json], key: str) -> WidgetSpec | None:
    """Who changed `key` on a section (`features[0]`, with the traces merged into it), or
    None when no claim of it was ever made there: the answer says so in words."""
    section = features[0]
    claims = [c for f in features for c in objects_in(f, "claims") if c.get("attribute_key") == key]
    changes = _changes(key, claims)
    if not changes:
        return None
    block = TimelineBlock(
        kind="timeline",
        entries=[c.entry for c in changes[:ENTRIES]],
        holds=_holds(key, claims),
    )
    return WidgetSpec(
        id=hashlib.sha256(
            json.dumps(["history", section["id"], key, block.model_dump()], sort_keys=True).encode()
        ).hexdigest()[:16],
        tool="history",
        title=f"{LABELS.get(key, key.capitalize())} of {feature_name(section)}",
        meta=CountMeta(kind="count", text=_plural(len(changes), "change")),
        blocks=[block],
        source="From the claims and their sources",
        undo=False,
        actions=[WidgetAction(id="history", label="Show in History")],
        sets={"history": [section["id"]]},
    )
