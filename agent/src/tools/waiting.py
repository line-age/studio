"""The claims waiting for review, one by one (plan 2026-12-18-001, review F6): what Studio's
table lists while "Waiting for review" is on, for the Agent to say."""

import json
from typing import Annotated, Any

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import Field

from src.answer.render import feature_name
from src.answer.schemas import WorkedOut
from src.clients.store_client import objects_in
from src.json_types import Json
from src.tools.handles import Handles
from src.tools.question import QuestionContext
from src.worked_out import context, counts, facts, network

# The most sections read for one answer, and the most rows shown; the rest are counted.
SECTIONS = 40
ROWS = 20
PERSON = "a person"


def _found_by(claim: Json) -> str:
    """Who proposed it: a tool by its name, a person never by theirs."""
    if claim.get("asserted_by_kind") != "pipeline":
        return PERSON
    return str(claim.get("asserted_by_name") or "a tool").split("@")[0]


def _value(key: str, claim: Json) -> str | None:
    said = facts.stated(key, claim)
    return said.value if said else None


def rows_of(features: list[Json], handles: Handles) -> list[Json]:
    """Every candidate claim of these sections, oldest first, with what holds now."""
    rows: list[Json] = []
    for feature in features:
        claims = objects_in(feature, "claims")
        for claim in claims:
            key = str(claim.get("attribute_key") or "")
            proposed = _value(key, claim)
            # As Studio's table lists them: a cited candidate with a value.
            if (
                claim.get("status") != "candidate"
                or proposed is None
                or not objects_in(claim, "citations")
            ):
                continue
            accepted = [
                s
                for c in claims
                if c.get("attribute_key") == key
                and c.get("status") == "accepted"
                and (s := facts.stated(key, c)) is not None
            ]
            held = facts.holding(key, accepted)
            cited = objects_in(claim, "citations")
            source: Json = cited[0] if cited else {}
            rows.append(
                {
                    "claim": handles.of(claim["id"]),
                    "section": feature_name(feature),
                    "fact": key,
                    "now": ", ".join(s.value for s in held) if held else "Unknown",
                    "proposed": proposed,
                    "source": ", ".join(
                        str(source[k]) for k in ("source_title", "locator") if source.get(k)
                    )
                    or None,
                    "found_by": _found_by(claim),
                    "made": str(claim.get("created_at") or "")[:10] or None,
                }
            )
    return sorted(rows, key=lambda r: r["made"] or "\uffff")


@tool(response_format="content_and_artifact")
def waiting_claims(
    runtime: ToolRuntime[QuestionContext, Any],
    set_handle: Annotated[
        str | None,
        Field(
            description='The set to look in, by the D handle a tool gave as `data`, e.g. "D1". Leave out for the whole network.'
        ),
    ] = None,
) -> tuple[str, Json]:
    """The claims waiting for review, one row each, oldest first: the section, the fact, what
    holds now, the value proposed, its source, who found it, and the claim's handle (C1). A
    table of them is drawn under the answer.
    Use when: the person asks what waits for review or what is proposed, claim by claim.
    Not for: how many sections have a proposal (find_sections with `proposal_waiting`);
    accepting or rejecting one, which only a person does, in Details."""
    question = runtime.context
    if set_handle is not None and set_handle.strip().lower() != "network":
        kept = question.data.get(set_handle.strip().upper())
        if kept is None or kept.kind != "sections":
            return (
                f"{set_handle} is not a set of sections a tool gave: leave it out for the network.",
                {},
            )
        ids = kept.ids
    else:
        listing = question.sections(question.network, True)
        ids = [s.id for s in network.sections_of(listing.rows) if s.waiting]
    read = context.read_many(question.store, ids[:SECTIONS])
    features = [read[i] for i in ids[:SECTIONS] if i in read]
    rows = rows_of(features, question.handles)
    view: Json = {
        "waiting": len(rows),
        "claims": rows[:ROWS],
        **({"more_claims_not_listed": len(rows) - ROWS} if len(rows) > ROWS else {}),
        **({"sections_not_read": len(ids) - SECTIONS} if len(ids) > SECTIONS else {}),
    }
    artifact: Json = {"features": features}
    if rows:
        by_section: dict[str, list[str]] = {}
        for feature in features:
            name = feature_name(feature)
            if any(r["section"] == name for r in rows):
                by_section.setdefault(name, []).append(feature["id"])
        table = counts.proposals_table(
            [{**r, "claim_id": question.handles.resolve(r["claim"])} for r in rows],
            by_section,
            len(rows),
            f"the first {SECTIONS} of {len(ids):,} sections" if len(ids) > SECTIONS else None,
        )
        fact = WorkedOut(
            handle=question.handles.worked(),
            what="count",
            text=f"{len(rows)} proposed value{'' if len(rows) == 1 else 's'} on "
            f"{len(by_section)} section{'' if len(by_section) == 1 else 's'}, not decided yet."
            + (
                f" Only the first {SECTIONS} of {len(ids)} sections were read, so there are more."
                if len(ids) > SECTIONS
                else ""
            ),
        )
        view["worked_out"] = [{"handle": fact.handle, "text": fact.text}]
        view["display"] = "A table of these appears automatically under the answer."
        artifact["worked_out"] = [fact.model_dump()]
        artifact["widgets"] = {fact.handle: table.model_dump(mode="json")}
    return json.dumps(view, ensure_ascii=False), artifact
