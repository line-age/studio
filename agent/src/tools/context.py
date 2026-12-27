"""What surrounds one section: its context, worked out by code, and the sections nearest
it."""

import json
from concurrent.futures import ThreadPoolExecutor
from typing import Annotated, Any

from langchain.tools import ToolRuntime
from langchain_core.tools import tool
from pydantic import Field

from src.answer.render import feature_name, is_traced_as_gone
from src.clients.store_client import StoreError, StoreReads, objects_in
from src.config import ANSWER_NEXT, CONTEXT_FOR, REPEAT
from src.json_types import Json
from src.tools.handles import Handles
from src.tools.question import After, DataSet, QuestionContext
from src.tools.views import not_found, own_claims, unresolved_feature, with_merged
from src.worked_out import context, geometry, leads, pack, section_card


def confirmed_lines(feature: Json, ends: Json) -> list[Json]:
    """The pipelines a person confirmed the section part of, as read."""
    return [
        ends[link["to_feature_id"]]
        for link in objects_in(feature, "links")
        if link["relation"] == "part_of"
        and link["status"] == "confirmed"
        and link["to_feature_id"] in ends
    ]


@tool(response_format="content_and_artifact")
def read_context(
    section_id: Annotated[str, Field(description='The id of the section, e.g. "s01".')],
    runtime: ToolRuntime[QuestionContext, Any],
) -> tuple[str, Json]:
    """What code works out about one section beyond its own claims: the first map that shows
    it, its end, its line with that line's claims, other traces of the same section, what it is
    drawn touching, where it lies, its length, what is not known, and leads on where to look.
    Use when: the person asks where a section is, when it first shows, what it touches, or
    where to look next, and it was not read for you.
    Not for: its recorded facts (read_feature); how far other sections are (find_nearby).
    Limit: three sections a question."""
    question = runtime.context
    resolved = question.resolve_feature_id(section_id)
    if resolved is None:
        return unresolved_feature(section_id)
    section_id = resolved
    with question.lock:
        if section_id in question.contexts_read:
            return f"You already read the context of {section_id}. Use that result.", {REPEAT: True}
        if len(question.contexts_read) >= CONTEXT_FOR:
            # Full context for a few sections; the rest are answered from their claims
            # (owner, 2026-11-14). Saying so costs no store read.
            return (
                f"Context is worked out for {CONTEXT_FOR} sections per question, and "
                "they are read. Answer the others from their claims."
            ), {}
        question.contexts_read.add(section_id)  # held now, so parallel calls do not both run
    try:
        content, artifact = _context_of(question.store, question.handles, section_id)
    except Exception:
        with question.lock:
            question.contexts_read.discard(section_id)  # a failed try can be tried again
        raise
    if "context_of" not in artifact:
        # Not a section, or no such id: nothing was read, so it uses no slot.
        with question.lock:
            question.contexts_read.discard(section_id)
        return content, artifact
    section = artifact["features"][0]
    kept = DataSet("sections", [section["id"]], feature_name(section), {section["id"]: section})
    view = {**json.loads(content), "data": question.keep(kept)}
    if question.by_model:
        view["next"] = WHOLE
    return json.dumps(view, ensure_ascii=False), {**artifact, ANSWER_NEXT: question.reads_next}


def _context_of(store: StoreReads, handles: Handles, section_id: str) -> tuple[str, Json]:
    try:
        feature = store.feature(section_id)
    except StoreError as error:
        if error.kind == "bad_request":
            return unresolved_feature(section_id)
        if error.kind == "not_found":
            return not_found(section_id)
        raise
    if feature.get("kind") != "section":
        return "Context is worked out for a section only.", {}
    # Counted as read with its merged traces, as read_feature counts it.
    merged, _ = with_merged(store, feature)
    known = {m["id"]: m for m in merged}

    def printings() -> context.Editions:
        try:
            return context.edition_years(store, feature.get("network"))
        except StoreError:
            # A help only: without it nothing is said of an earlier printing.
            return context.Editions([], complete=False)

    # Independent store reads, at once.
    with ThreadPoolExecutor(max_workers=3) as pool:
        ends_job = pool.submit(context.read_ends, store, feature, known)
        editions_job = pool.submit(printings)
        near_job = pool.submit(context.find_neighbours, store, feature)
        ends, editions, near = ends_job.result(), editions_job.result(), near_job.result()
    touching = context.read_many(store, [sid for sid, _, _ in near.found], known=ends)
    found: list[tuple[Json, geometry.Meets]] = [
        (touching[sid], meets) for sid, meets, _ in near.found if sid in touching
    ]
    unmeasured = near.unmeasured or (
        "some of them could not be read just now" if len(found) < len(near.found) else None
    )
    worked = (
        context.edition_facts(feature, ends, editions, handles.worked, merged)
        + context.link_facts(feature, ends, handles.worked)
        + context.no_pipeline_fact(feature, handles.worked)
        + context.neighbour_facts(feature, found, unmeasured, handles.worked)
        + context.place_facts(feature, handles.worked)
        + context.gap_facts(feature, merged, handles.worked, confirmed_lines(feature, ends))
    )
    view: Json = {
        "section": feature_name(feature),
        "worked_out": [
            {"handle": w.handle, "text": w.text} | ({"values": w.values} if w.values else {})
            for w in worked
        ],
    }
    # Its pipeline's own claims, kept apart: they are the pipeline's, not the section's.
    lines = confirmed_lines(feature, ends)
    if lines:
        view["its_pipeline"] = [
            {
                "pipeline": context.pipeline_words(line),
                "claims_of_the_pipeline": own_claims(line, handles),
            }
            for line in lines
        ]
    scope = {feature["id"], *known}
    # A proposed same_as, whichever end this section is, to a trace (not a line traced
    # as gone, whose end is the editions' to say).
    twins = [
        (link, ends[other_id])
        for link in objects_in(feature, "links")
        if link["relation"] == "same_as"
        and link["status"] == "proposed"
        and (
            other_id := link["to_feature_id"]
            if link["from_feature_id"] == feature["id"]
            else link["from_feature_id"]
        )
        in ends
        and not is_traced_as_gone(ends[other_id])
    ]
    neighbours = [other for other, _ in found if other["id"] not in scope]
    # The pipelines those neighbours and twins are in: where it may belong (rule 8).
    their_lines = context.read_many(
        store,
        [
            link["to_feature_id"]
            for other in [*neighbours, *(t for _, t in twins)]
            for link in leads.confirmed_in(other)
        ],
        known=ends,
    )
    found_leads = leads.find_leads(
        feature,
        merged,
        neighbours,
        lines,
        twins,
        editions,
        handles.lead,
        their_lines=their_lines,
    )
    if found_leads:
        view["leads"] = [
            {"handle": lead.handle, "rule": lead.rule, "text": lead.text}
            | ({"about": lead.attribute} if lead.attribute else {})
            for lead in found_leads
        ]
    if found:
        # Each neighbour's own claims, kept under it: they are that section's.
        view["drawn_touching"] = [
            {
                "section": feature_name(other),
                "claims_of_that_section": own_claims(other, handles),
            }
            for other, _ in found
        ]
    artifact = {
        "context_of": feature["id"],
        "features": [feature, *merged],
        "context_features": [
            *ends.values(),
            *(other for other, _ in found),
            *(line for i, line in their_lines.items() if i not in ends),
        ],
        "worked_out": [w.model_dump() for w in worked],
        "leads": [lead.model_dump() for lead in found_leads],
        # The section's card (Figma `122:140`), drawn by code when the person asks about
        # the section as a whole; never shown to the model.
        "cards": {feature["id"]: _card(section_card.section_card(feature, merged, lines, ends))},
        # The same, kept whole: cite's brief (contract/section-pack.schema.json).
        "pack": pack.build_pack(
            feature,
            merged,
            ends,
            lines,
            [(touching[sid], meets, gap) for sid, meets, gap in near.found if sid in touching],
            # cite's brief says what is drawn and held, never what is not known.
            [w for w in worked if w.what not in ("built", "missing")],
            found_leads,
            handles.of,
        ).model_dump(),
    }
    return json.dumps(view, ensure_ascii=False), artifact


WHOLE = (
    "Asked about this section as a whole: answer now with `card` true, and code draws its "
    "card. No other call is needed."
)


def _card(card: section_card.Card) -> Json:
    return {"widget": card.widget.model_dump(mode="json"), "unknown": card.unknown}


@tool(response_format="content_and_artifact")
def find_nearby(
    section_id: Annotated[
        str,
        Field(description="The id of the section to measure from. Use the attached section's id."),
    ],
    runtime: ToolRuntime[QuestionContext, Any],
    after: After = "answer",
) -> tuple[str, Json]:
    """The sections nearest one section, nearest first, with the distance and what each shares
    with it (owner, operator, size, first map).
    Use when: the person asks what is near, close to, or similar to a section.
    Not for: sections near a town; that is find_sections with `near`."""
    question = runtime.context
    store, handles = question.store, question.handles
    if section_id in question.nearby_read:
        return f"You already looked near {section_id}. Use that result.", {REPEAT: True}
    try:
        feature = store.feature(section_id)
    except StoreError as error:
        if error.kind in ("not_found", "bad_request"):
            return not_found(section_id)
        raise
    if feature.get("kind") != "section":
        return "Nearby sections are found for a section only.", {}
    question.nearby_read.add(section_id)
    question.reads_next = question.reads_next or after == "read"
    near = context.find_nearby(store, feature)
    read = context.read_many(store, [sid for sid, _ in near.found])
    found = [
        (read[sid], gap)
        for sid, gap in near.found
        if sid in read and not is_traced_as_gone(read[sid])
    ]
    unmeasured = near.unmeasured or (
        "some of them could not be read just now" if len(read) < len(near.found) else None
    )
    worked = context.nearby_facts(feature, found, unmeasured, handles.worked)
    kept = DataSet(
        "sections",
        [other["id"] for other, _ in found],
        f"the sections nearest {feature_name(feature)}",
    )
    view: Json = {
        "section": feature_name(feature),
        "data": question.keep(kept),
        "worked_out": [{"handle": w.handle, "text": w.text} for w in worked],
        "nearby": [
            {
                "section": feature_name(other),
                "claims_of_that_section": own_claims(other, handles),
            }
            for other, _ in found
        ],
    }
    artifact = {
        ANSWER_NEXT: after == "answer",
        "nearby_of": feature["id"],
        "context_features": [feature, *(other for other, _ in found)],
        "worked_out": [w.model_dump() for w in worked],
    }
    return json.dumps(view, ensure_ascii=False), artifact
