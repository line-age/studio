"""The person's buttons: Propose, Search, what came of a card, Start fresh and a next step.
No model."""

# pyright: reportMissingTypeStubs=false
# (langgraph ships py.typed, but its namespace is shared by several distributions, so
# strict mode reports langgraph.graph as having no stubs. Its own annotations still check.)

from langchain_core.messages import AIMessage, RemoveMessage
from langgraph.graph.message import REMOVE_ALL_MESSAGES
from pydantic import BaseModel

from src.agent.deps import Deps
from src.agent.nodes.cite import ask_for_places, ask_of, offer_search
from src.agent.question import pressed
from src.agent.reply import CARD_GONE, STORE_FAILURES, finish
from src.agent.state import AgentState
from src.answer.render import FIXED_LINES, feature_name
from src.answer.schemas import Answer, CitationRequest, Ref, Statement, StatementKind
from src.clients import store_writer
from src.clients.store_client import StoreError, object_in, objects_in
from src.clients.value_rules import READ_FROM_PIPELINE
from src.flows import change_flow, cite_flow, cite_input
from src.flows.cite_networks import cite_network, searchable
from src.json_types import Json
from src.tools.views import with_merged
from src.worked_out.context import route_lines
from src.worked_out.places import towns_along


class _Card(BaseModel):
    id: str


class _Drawn(BaseModel):
    change: _Card | None = None
    search: _Card | None = None
    view: _Card | None = None


class _Kept(BaseModel):
    statements: list[_Drawn] = []


def _cards_in(state: AgentState) -> set[str]:
    """The ids of every card in this thread: change and search offers, changes to the
    view, and the handles of what cite found."""
    ids = set(object_in(object_in(state, "cite"), "findings").keys())
    for m in state["messages"]:
        if not isinstance(m, AIMessage):
            continue
        try:
            kept = _Kept.model_validate(m.additional_kwargs.get("answer") or {})
        except ValueError:
            continue
        for st in kept.statements:
            ids |= {card.id for card in (st.change, st.search, st.view) if card}
    return ids


def propose(deps: Deps, state: AgentState) -> Json:
    """The person pressed Propose on a finding: write it to store as a candidate claim.
    No model; code finds the finding, reads the section again and sends the bundle."""
    store, writer = deps.store, deps.writer
    message, action = pressed(state)
    handle = (action.finding or "").strip().upper()
    record = object_in(object_in(state, "cite"), "findings").get(handle)

    def say(kind: StatementKind, text: str, refs: list[Ref] | None = None) -> Json:
        answer_ = Answer(statements=[Statement(kind=kind, text=text, refs=refs or [])])
        return finish(answer_, message, [])

    if record is None:
        return say("refusal", cite_flow.CITE_LINES["not_found_finding"])
    f = record["finding"]
    if not f.get("proposable", True):
        return say(
            "refusal", cite_flow.CITE_LINES["not_proposable"].format(why=f["not_proposable"])
        )
    if writer is None:
        return say("failure", cite_flow.CITE_LINES["store_write_failed"])
    try:
        feature = store.feature(f["section_id"])
        merged, _ = with_merged(store, feature)
    except StoreError as error:
        return say("failure", FIXED_LINES[STORE_FAILURES.get(error.kind, "store_unreachable")])
    # Where it goes: its section, or the pipeline that section is confirmed part of.
    # An owner belongs to the pipeline; a size or a build date to the section.
    target = (action.target or "").strip() or feature["id"]
    if target != feature["id"]:
        in_it = any(
            link["relation"] == "part_of"
            and link["status"] == "confirmed"
            and link["from_feature_id"] == feature["id"]
            and link["to_feature_id"] == target
            for link in objects_in(feature, "links")
        )
        if not in_it or record["store_key"] not in READ_FROM_PIPELINE:
            return say("refusal", cite_flow.CITE_LINES["not_its_pipeline"])
        try:
            feature, merged = store.feature(target), []
        except StoreError as error:
            return say("failure", FIXED_LINES[STORE_FAILURES.get(error.kind, "store_unreachable")])
    subject = feature_name(feature)
    what = {"built": "build date"}.get(f["attribute"], f["attribute"].replace("_", " "))
    held = cite_flow.held_in_store(record, [feature, *merged])
    if held is not None:
        text = cite_flow.CITE_LINES["already_in_store"].format(
            value=f["value"], what=what, subject=subject, status=held["status"]
        )
        return say("refusal", text, [Ref(type="feature", id=feature["id"], label=subject)])
    try:
        written = writer.propose(store_writer.bundle(record, feature["id"]))
    except StoreError:
        return say("failure", cite_flow.CITE_LINES["store_write_failed"])
    claim_id = written["ids"].get("claim")
    refs = [Ref(type="feature", id=feature["id"], label=subject)]
    if claim_id:
        refs.insert(
            0,
            Ref(
                type="claim",
                id=claim_id,
                feature_id=feature["id"],
                attribute=record["store_key"],
                status="candidate",
                asserter="pipeline",
                label=subject,
                source=cite_flow.reference_of(record),
            ),
        )
    text = cite_flow.CITE_LINES["proposed"].format(
        value=f["value"] if f["attribute"] != "built" else f["date_words"],
        what=what,
        subject=subject,
        reference=cite_flow.reference_of(record),
    )
    return say("proposed", text, refs)


def outcome(state: AgentState) -> Json:
    """The person's press on a card, reported by Studio once it is done: recorded in
    the thread so every reader sees the card's state. No model, nothing written; a
    change was already made by Studio, as the person."""
    message, action = pressed(state)
    known = _cards_in(state)
    if action.state is None or (action.offer or "") not in known:
        line = Statement(kind="refusal", text=CARD_GONE)
    else:
        line = Statement(kind="changed", text=change_flow.OUTCOME_LINES[action.state])
    return finish(Answer(statements=[line]), message, [])


def search(deps: Deps, state: AgentState) -> Json:
    """The person pressed Search on a search offer: start the search it offered, as
    the thread keeps it, with what the person changed on its card. No model."""
    message, action = pressed(state)
    offer_id = action.offer or ""
    cite_state = dict(object_in(state, "cite"))
    offers = dict(object_in(cite_state, "offers"))
    job = offers.get(offer_id)

    def say(text: str) -> Json:
        return finish(Answer(statements=[Statement(kind="refusal", text=text)]), message, [])

    if job is None:
        return say(CARD_GONE)
    if job.get("ran"):
        return say(cite_flow.CITE_LINES["already_searched"])
    if deps.cite is None:
        return say(cite_flow.CITE_LINES[deps.no_search])
    if action.change is not None:
        changed = cite_flow.changed(job, action.change)
        if isinstance(changed, str):
            return say(changed)
        job = changed
    ask = ask_of(job)
    ref = Ref(type="feature", id=job["section_id"], label=job["subject"])
    line = Statement(
        kind="citation_request",
        text=cite_flow.starting_line(ask, job["subject"]),
        refs=[ref],
        request=CitationRequest(
            feature_id=job["section_id"],
            attribute_keys=job["attributes"],
            hints=job.get("hints") or [],
        ),
    )
    out = finish(Answer(statements=[line]), message, [])
    out["steps"] = [{"text": "Starting the search", "done": False}]
    # Marked run only once cite has started it (start_cite_search): a search that could
    # not start can be pressed again.
    job = {k: v for k, v in job.items() if k != "hints"}
    return {**out, "cite_job": {**job, "offer": offer_id}}


def fresh_start(state: AgentState) -> Json:
    """The person pressed Start fresh: every message goes, what cite found stays (its
    findings by handle, earlier searches, a request waiting for towns), so Propose and
    steering still work. No model, nothing written to store."""
    return {
        "messages": [RemoveMessage(id=REMOVE_ALL_MESSAGES)],
        "answer": None,
        "answers": None,
        "tools": [],
        "blocked": [],
        "steps": [],
        "cite_job": None,
    }


def way(deps: Deps, state: AgentState) -> Json:
    """The person pressed a next step under an answer (Figma section 34): answer with the
    card that acts, as the thread keeps the way (Studio sends only its id). Search
    brings the search card, never a search; Add brings the change card. No model,
    nothing spent or written."""
    message, action = pressed(state)
    cite_state = dict(object_in(state, "cite"))
    kept = object_in(cite_state, "ways").get(action.offer or "")
    if kept is None and action.offer is None and action.section_id and action.attribute:
        # Search pressed on an Unknown fact in Studio's Details: a next step to search.
        kept = {"kind": "search", "section_id": action.section_id, "attribute": action.attribute}

    def say(statement: Statement) -> Json:
        return {**finish(Answer(statements=[statement]), message, []), "cite": cite_state}

    if kept is None:
        return say(Statement(kind="refusal", text=CARD_GONE))
    try:
        section = deps.store.feature(kept["section_id"])
        line = deps.store.feature(kept["pipeline_id"]) if kept["kind"] == "add" else None
    except StoreError as error:
        failed = STORE_FAILURES.get(error.kind, "store_unreachable")
        return say(Statement(kind="failure", text=FIXED_LINES[failed]))
    refs = [Ref(type="feature", id=section["id"], label=feature_name(section))]
    if line is not None:
        return say(
            change_flow.offer(
                change_flow.Request(kind="add", target="this pipeline"),
                [section],
                [line],
                find_pipeline=lambda _: [],
                pipeline_names=lambda ids: _names(deps, ids),
            )
        )
    if deps.cite is None:
        return say(Statement(kind="refusal", text=cite_flow.CITE_LINES[deps.no_search]))
    if cite_network(section.get("network")) is None:
        return say(Statement(kind="refusal", text=cite_flow.CITE_LINES["network_not_searched"]))
    if kept["attribute"] not in searchable(section.get("network")):
        line = cite_flow.cannot_look([str(kept["attribute"])], section.get("network"))
        return say(Statement(kind="refusal", text=line))
    attributes = [kept["attribute"]]
    places = towns_along(route_lines(section))
    if not places:
        return say(
            ask_for_places(
                cite_state,
                cite_flow.AskForPlaces(section["id"], attributes),
                refs,
                section.get("network"),
                feature_name(section),
            )
        )
    ask = cite_input.CiteAsk(section["id"], attributes, places, from_line=True)
    return say(offer_search(deps, cite_state, ask, refs, feature_name(section), []))


def _names(deps: Deps, ids: list[str]) -> dict[str, str]:
    out: dict[str, str] = {}
    for fid in dict.fromkeys(ids):
        try:
            out[fid] = feature_name(deps.store.feature(fid))
        except StoreError:
            continue
    return out
