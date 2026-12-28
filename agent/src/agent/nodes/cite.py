"""Searching with cite: the offer an answer makes, then starting, following and reporting
a search. Code writes every sentence of it; no model."""

import time
import uuid
from typing import Any

from pydantic import TypeAdapter

from src.agent import flags
from src.agent.deps import Deps
from src.agent.generate.turn import Turn
from src.agent.question import people_words
from src.agent.reply import STORE_FAILURES, replace_reply
from src.agent.state import AgentState
from src.answer.render import FIXED_LINES, Read
from src.answer.schemas import Answer, Draft, Ref, RuledOut, SearchOffer, Statement, YearsBasis
from src.clients.cite_service import LONGEST_WAIT, CiteBusy, CiteService
from src.clients.store_client import StoreError, object_in, objects_in
from src.config import CITE_STEPS
from src.flows import change_flow, cite_flow, cite_input
from src.flows.cite_networks import CITE_FACTS, cite_network, searchable
from src.flows.cite_result import CiteResult
from src.json_types import Json
from src.tools.views import with_merged
from src.worked_out import context

_PAIRS: TypeAdapter[list[tuple[str, str]]] = TypeAdapter(list[tuple[str, str]])


def _pairs(value: object) -> list[tuple[str, str]]:
    """Ruled-out values as the thread keeps them: [attribute, value] lists in JSON."""
    return _PAIRS.validate_python(value or [])


def _replace_request(state: AgentState, line: str) -> list[Statement]:
    """The answer so far, its "Searching..." line replaced by `line`."""
    statements = Answer.model_validate(state.get("answer")).statements
    return [
        Statement(kind="citation_request", text=line, refs=st.refs)
        if st.kind == "citation_request" and st.request is not None
        else st
        for st in statements
    ]


def _cite_input(
    deps: Deps, ask: cite_input.CiteAsk
) -> tuple[Json, cite_input.Reasons, str | None] | str:
    """cite's input for one search, read from store, with the reasons the search card
    says and the section's network; or the line saying why there is none (no printing shows it, store cannot be
    read, nothing to search by)."""
    store = deps.store
    try:
        feature = store.feature(ask.section_id)
        merged, _ = with_merged(store, feature)
        line_id = next(
            (
                link["to_feature_id"]
                for link in objects_in(feature, "links")
                if link["relation"] == "part_of"
                and link["status"] == "confirmed"
                and link["from_feature_id"] == feature["id"]
            ),
            None,
        )
        try:
            pipeline = store.feature(line_id) if line_id else None
        except StoreError:
            pipeline = None  # a name hint only
        try:
            editions = context.edition_years(store, feature.get("network"))
        except StoreError:
            editions = context.Editions([], complete=False)
        section = cite_input.build(ask, feature, merged, pipeline, editions)
        why = cite_input.reasons(ask, feature, merged, editions)
    except cite_input.NoEdition:
        return cite_flow.CITE_LINES["no_edition"]
    except StoreError as error:
        return FIXED_LINES[STORE_FAILURES.get(error.kind, "store_unreachable")]
    if not section["places"] and not section["name"]:
        return cite_flow.CITE_LINES["nothing_to_search_by"]
    return section, why, feature.get("network")


def ask_of(job: Json) -> cite_input.CiteAsk:
    return cite_input.CiteAsk(
        section_id=job["section_id"],
        attributes=job["attributes"],
        places=job["places"],
        years=tuple(job["years"]) if job.get("years") else None,
        ruled_out=_pairs(job.get("ruled_out")),
        from_line=bool(job.get("from_line")),
        no_years=bool(job.get("no_years")),
    )


def ask_for_places(
    cite_state: Json,
    verdict: cite_flow.AskForPlaces,
    refs: list[Ref],
    network: str | None,
    subject: str,
) -> Statement:
    """A search card that waits for a town: nothing to search by yet. Recorded as the
    pending search, so the person's next words can give the towns, and as an offer, so a
    town added on the card can start it."""
    cite_flow.searched_on(cite_state, verdict.section_id, network)
    cite_state["pending"] = {
        "section_id": verdict.section_id,
        "attributes": verdict.attributes,
    }
    offer_id = str(uuid.uuid4())
    can = list(searchable(network))
    cite_state["offers"] = {
        **object_in(cite_state, "offers"),
        offer_id: {
            "section_id": verdict.section_id,
            "attributes": verdict.attributes,
            "searchable": can,
            "places": [],
            "years": None,
            "ruled_out": [],
            "subject": subject,
            "from_line": False,
            "hints": [],
        },
    }
    return Statement(
        kind="search_offer",
        text=cite_flow.offer_line(verdict.attributes),
        refs=refs,
        search=SearchOffer(
            id=offer_id,
            section_id=verdict.section_id,
            attributes=verdict.attributes,
            searchable=can,
            left_out=verdict.left_out,
            ready=False,
        ),
    )


def offer_search(
    deps: Deps,
    cite_state: Json,
    verdict: cite_input.CiteAsk,
    refs: list[Ref],
    subject: str,
    hints: list[Any],
) -> Statement:
    """The search card for an ask the guard let through, read from store, and recorded
    in the thread for Search to start; or the line saying why there is none."""
    given = _cite_input(deps, verdict)
    if isinstance(given, str):
        return Statement(kind="citation_request", text=given, refs=refs)
    section, why, network = given
    offer_id = str(uuid.uuid4())
    window = section.get("search_window")
    can = list(searchable(network))
    line = Statement(
        kind="search_offer",
        text=cite_flow.offer_line(verdict.attributes),
        refs=refs,
        search=SearchOffer(
            id=offer_id,
            section_id=verdict.section_id,
            attributes=verdict.attributes,
            searchable=can,
            left_out=verdict.left_out,
            name=section.get("name"),
            years=[window["from"], window["to"]] if window else [],
            places=section["places"],
            from_line=verdict.from_line,
            years_basis=YearsBasis.model_validate(why.years),
            ruled_out=[RuledOut.model_validate(r) for r in why.ruled_out],
            line_type=section.get("line_type"),
        ),
    )
    cite_flow.searched_on(cite_state, verdict.section_id, network)
    cite_state["pending"] = None
    cite_state["offers"] = {
        **object_in(cite_state, "offers"),
        offer_id: {
            "section_id": verdict.section_id,
            "attributes": verdict.attributes,
            "searchable": can,
            "places": verdict.places,
            "years": list(verdict.years) if verdict.years else None,
            "ruled_out": [list(r) for r in verdict.ruled_out],
            "subject": subject,
            "from_line": verdict.from_line,
            "hints": [h.model_dump() for h in hints],
        },
    }
    return line


def with_search(turn: Turn, draft: Draft, rendered: Answer, read: Read) -> Json:
    """The checked answer asks for a search: the guard decides (plan D8), and the
    request's statement becomes code's line for what happens next."""
    store = turn.deps.store
    cite_state = dict(turn.cite_state)
    pairs = [
        (d, r)
        for d, r in zip(draft.statements, rendered.statements, strict=True)
        if r.kind == "citation_request"
    ]

    def gaps(section_id: str) -> list[str]:
        # What the section is missing, read from store; on a failed read, the
        # model's own attribute stands (an empty answer would say nothing is).
        try:
            feature = store.feature(section_id)
            merged, _ = with_merged(store, feature)
            pipeline_id = change_flow.confirmed_pipeline(feature)
            pipeline = store.feature(pipeline_id) if pipeline_id else None
        except StoreError:
            return [d.attribute for d, _ in pairs if d.attribute] or list(CITE_FACTS)
        searched = cite_network(feature.get("network"))
        facts = searched.facts if searched else tuple(CITE_FACTS)
        return context.search_gaps(feature, merged, pipeline, facts)

    verdict = cite_flow.check_request(
        [d for d, _ in pairs],
        [r for _, r in pairs],
        read,
        people_words(turn.state["messages"]),
        object_in(turn.searches, "findings"),
        turn.searches["runs"],
        gaps=gaps,
        pending=turn.searches["pending"],
    )
    refs = [ref for _, r in pairs for ref in r.refs if ref.type == "feature"][:1]
    subject = refs[0].label if refs and refs[0].label else "the section"
    if isinstance(verdict, cite_flow.Refused):
        line = Statement(kind="citation_request", text=verdict.line, refs=refs)
    elif isinstance(verdict, cite_flow.AskForPlaces):
        asked_of = read.features.get(verdict.section_id) or {}
        line = ask_for_places(cite_state, verdict, refs, asked_of.get("network"), subject)
    else:
        # Guard passed: offered as a card, never started from words (plan 2b). Only
        # the person's Search starts it: a search costs money and minutes.
        hints = [h for _, r in pairs if r.request for h in r.request.hints]
        line = offer_search(turn.deps, cite_state, verdict, refs, subject, hints)
    first = rendered.statements.index(pairs[0][1])
    # Nothing is searched yet (it waits for Search), so what the answer says is not
    # known stays: the person reads it above the search card.
    kept = [st for st in rendered.statements if st.kind != "citation_request"]
    answer_ = Answer(statements=[*kept[:first], line, *kept[first:]])
    return {**turn.end(answer_), "cite": cite_state}


def _service(deps: Deps) -> CiteService:
    """The search service. Only a Search press reaches the search nodes, and it is
    refused when there is no service, so a missing one here is a bug."""
    if deps.cite is None:
        raise ValueError("a search node was reached with no search service")
    return deps.cite


def _job(state: AgentState) -> Json:
    """The search a search node follows: set by start_cite_search before the others run."""
    job = state.get("cite_job")
    if job is None:
        raise ValueError("a search node was reached with no search")
    return job


def _wait_for_turn(deps: Deps, state: AgentState, job: Json, section: Json) -> Json | None:
    """One pass of waiting while another chat's search runs: the graph then tries to start
    again. None once it has waited too long. The pause comes after the try, so a pass
    Studio's Stop left behind starts nothing."""
    since = job.get("waiting_since")
    if since is None:
        waiting = {**job, "waiting_since": time.time(), "section": section}
        steps = [{**item, "done": True} for item in state.get("steps") or []]
        step = {"text": "Waiting for another search to finish", "done": False, "by": "cite"}
        return {"cite_job": waiting, "steps": [*steps, step]}
    if time.time() - since >= LONGEST_WAIT:
        return None
    time.sleep(deps.cite_poll)
    return {}


def search_started(state: AgentState) -> str:
    """Where the graph goes after trying to start a search: on to follow it, round again
    while another runs, or to the end when there is none."""
    job = state.get("cite_job")
    if not job:
        return "end"
    return "follow_cite_search" if job.get("run") else "start_cite_search"


def start_cite_search(deps: Deps, state: AgentState) -> Json:
    job = dict(object_in(state, "cite_job"))
    ask = ask_of(job)

    def stop(line: str) -> Json:
        return replace_reply(state, _replace_request(state, line), cite_job=None)

    section = job.pop("section", None)
    if section is None:
        given = _cite_input(deps, ask)
        if isinstance(given, str):
            return stop(given)
        section, _, _ = given
    try:
        run = _service(deps).start(section)
    except CiteBusy:
        waited = _wait_for_turn(deps, state, job, section)
        return stop(cite_flow.CITE_LINES["busy"]) if waited is None else waited
    job.pop("waiting_since", None)
    window = section.get("search_window")
    cite_state = dict(object_in(state, "cite"))
    cite_state["runs"] = [
        *(cite_state.get("runs") or []),
        {
            "section_id": ask.section_id,
            "subject": job["subject"],
            "attributes": ask.attributes,
            "places": ask.places,
            "years": [window["from"], window["to"]] if window else None,
            "ruled_out": [list(r) for r in ask.ruled_out],
            "from_line": ask.from_line,
            "outcome": "running",
        },
    ]
    # The line says the years cite will really read, now that they are known.
    asked = cite_input.CiteAsk(
        ask.section_id,
        ask.attributes,
        ask.places,
        (window["from"], window["to"]) if window else None,
        ask.ruled_out,
        ask.from_line,
    )
    statements = [
        st.model_copy(update={"text": cite_flow.looking_line(asked, job["subject"])})
        if st.kind == "citation_request" and st.request is not None
        else st
        for st in Answer.model_validate(state.get("answer")).statements
    ]
    if job.get("offer") in object_in(cite_state, "offers"):
        offers = dict(cite_state["offers"])
        offers[job["offer"]] = {**offers[job["offer"]], "ran": True}
        cite_state["offers"] = offers
    out = replace_reply(state, statements, cite_job={**job, "run": run.id}, cite=cite_state)
    out["steps"] = [
        *out["steps"],
        {"text": "Searching our sources", "done": False, "by": "cite"},
    ]
    return out


def follow_cite_search(deps: Deps, state: AgentState) -> Json:
    """One pass: wait a little for news from the search, then show it. The graph
    loops here until the search ends; each pass tells cite someone is still there."""
    job = _job(state)
    run = _service(deps).get(job["run"])
    if run is None:
        return {}
    run.touch()
    deadline = time.monotonic() + deps.cite_poll
    lines = run.take_lines()
    while not lines and not run.done() and time.monotonic() < deadline:
        time.sleep(min(0.25, deps.cite_poll))
        run.touch()
        lines = run.take_lines()
    out: Json = {}
    counts = run.matched()
    if counts is not None and not job.get("matched"):
        # Said once, when our journals have answered; the report takes its place.
        feature = Ref(type="feature", id=job["section_id"], label=job["subject"])
        step = cite_flow.matched_step(counts, feature)
        statements = Answer.model_validate(state.get("answer")).statements
        out = replace_reply(state, [*statements, step], cite_job={**job, "matched": True})
        out["steps"] = state.get("steps") or []
    if not lines:
        return out
    steps = [{**item, "done": True} for item in state.get("steps") or []]
    # The search's own lines, newest last; the last stays open while it runs.
    cited = [item for item in steps if item.get("by") == "cite"]
    others = [item for item in steps if item.get("by") != "cite"]
    cited += [{"text": line, "done": True, "by": "cite"} for line in lines]
    cited = cited[-CITE_STEPS:]
    cited[-1] = {**cited[-1], "done": run.done()}
    return {**out, "steps": [*others, *cited]}


def still_searching(deps: Deps, state: AgentState) -> str:
    run = _service(deps).get(_job(state)["run"])
    return "report_cite_search" if run is None or run.done() else "follow_cite_search"


def report_cite_search(deps: Deps, state: AgentState) -> Json:
    store = deps.store
    job = _job(state)
    run = _service(deps).get(job["run"])
    cite_state = dict(object_in(state, "cite"))
    findings = dict(object_in(cite_state, "findings"))
    feature_ref = Ref(type="feature", id=job["section_id"], label=job["subject"])
    outcome = "nothing came back"
    noted = flags.of_search(None, None, lost=True)
    if run is None:
        report = [Statement(kind="searched", text=cite_flow.CITE_LINES["lost"], refs=[feature_ref])]
    elif run.result() is None:
        report = [
            Statement(kind="searched", text=cite_flow.failed_line(run.error()), refs=[feature_ref])
        ]
        noted = flags.of_search(None, run.error())
    else:
        try:
            result = CiteResult.model_validate(run.result())
        except ValueError:
            result = None
        if result is None:
            report = [
                Statement(kind="searched", text=cite_flow.CITE_LINES["failed"], refs=[feature_ref])
            ]
            noted = flags.of_search(None, "invalid_result")
        else:
            records = cite_flow.findings_of(result, job["section_id"], len(findings) + 1)
            try:
                feature = store.feature(job["section_id"])
                cite_flow.mark_held(records, [feature, *with_merged(store, feature)[0]])
            except StoreError:
                pass  # unread, a finding stays "not in store"; Propose checks again
            for record in records:
                findings[record["finding"]["handle"]] = record
            report = cite_flow.report(
                result, records, job["attributes"], job["section_id"], job["subject"]
            )
            handles = [r["finding"]["handle"] for r in records]
            outcome = f"found {', '.join(handles)}" if handles else "nothing found"
            if result.status != "ok":
                outcome = "cite could not search it"
            noted = flags.of_search(run.result(), None, found=len(records))
    runs = list(cite_state.get("runs") or [])
    if runs:
        runs[-1] = {**runs[-1], "outcome": outcome}
    cite_state |= {"runs": runs, "findings": findings}
    # The counts shown while it ran go: the report has them, or says why there are none.
    statements = [
        st
        for st in Answer.model_validate(state.get("answer")).statements
        if st.journals is None or st.journals.opened is not None
    ]
    return replace_reply(
        state,
        [*statements, *report],
        cite=cite_state,
        cite_job=None,
        flags=[*(state.get("flags") or []), *noted],
    )
