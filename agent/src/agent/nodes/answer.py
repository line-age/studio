"""Answering a question: read what is attached, let the model draft, render, check, retry
once. A change asked in words is code's card, with no model."""

import re
from collections.abc import Callable
from typing import Any, cast

from langchain_core.messages import AIMessage, HumanMessage, ToolCall, ToolMessage
from langchain_core.runnables import RunnableConfig
from langgraph.config import get_stream_writer

from src.agent.deps import Deps
from src.agent.nodes.change import change_offer
from src.agent.nodes.cite import with_search
from src.agent.prefetch import Prefetched
from src.agent.question import carried as carried_from
from src.agent.question import earlier_questions, last_message, question_of, to_read
from src.agent.reply import STORE_FAILURES, Steps, finish
from src.agent.state import AgentState
from src.answer import prose
from src.answer.grounding import ASKED, FIXED, problems_of, reads_from
from src.answer.render import (
    ASKED_LIST,
    FIXED_LINES,
    Read,
    Unfillable,
    earlier_handle,
    failure,
    feature_name,
    render,
    say_once,
    which_earlier,
)
from src.answer.schemas import NETWORKS, Answer, Draft, DraftRef, Question, Ref, Statement
from src.answer.tracer import name_tracers
from src.answer.widgets import WidgetSpec
from src.clients import model_errors
from src.clients.store_client import StoreError, object_in, objects_in
from src.clients.value_rules import facts_line
from src.config import (
    CONTEXT_FOR,
    HISTORY_ANSWER_CHARS,
    HISTORY_QUESTION_CHARS,
    HISTORY_TURNS,
    MAX_ATTACHED,
    MAX_QUESTION_CHARS,
)
from src.flows import change_flow, cite_flow, next_steps, read_flow, view_flow
from src.flows.cite_networks import cite_network
from src.json_types import Json
from src.prompts.retry import RETRY
from src.tools import BY_NAME
from src.tools.question import QuestionContext, run_tool
from src.worked_out import fact_history, section_card

_PROPOSE_WORDS = re.compile(
    r"\b(propose|proposing|save|add)\b.*\b(it|this|that|them|finding)\b", re.IGNORECASE
)


def _stream_writer() -> Callable[[Json], None]:
    """The graph's custom stream, where Studio follows the steps while the loop runs; a
    no-op when the node is run outside a graph (a unit test)."""
    try:
        return get_stream_writer()
    except RuntimeError:
        return _nowhere


def _nowhere(_: Json) -> None:
    return None


def _prompt(question: Question, steering: Json | None = None, carried: bool = False) -> str:
    lines = [question.words, ""]
    if question.about:
        lines.append(
            "Nothing is attached to this message. The person's last question was about "
            "these, read again for you now. If this message goes on about them (a "
            'follow-up, "try again", "and its owner?"), answer about them. If it '
            "asks for something else, answer it as if nothing were attached:"
            if carried
            else "Attached:"
        )
        for item in question.about:
            where = f" on {item.on.model_dump(exclude_none=True)}" if item.on else ""
            if item.kind in ("claim", "citation") and item.on and item.on.sectionId:
                lines.append(
                    f"- a {item.kind}, id {item.id}, on the section {item.on.sectionId}"
                    + (f" ({item.on.attribute})" if item.on.attribute else "")
                    + ". It is in that section's result."
                )
            else:
                lines.append(f"- a {item.kind}, id {item.id}{where}")
    elif steering:
        lines.append(
            f"Nothing is attached. The latest search in this chat was about "
            f"{steering['name']} (id {steering['id']}): a message steering the search "
            "(other years, towns, not that value, another attribute) is about it."
        )
    else:
        lines.append("Nothing is attached.")
    lines += ["", facts_line(question.network)]
    return "\n".join(lines)


def _history(messages: list[Any], current: HumanMessage) -> str:
    """The last few turns as words, so the model knows what "it" or "try again" means.
    Never a source: a value still enters only through a slot filled from this run."""
    lines: list[str] = []
    for m in messages:
        if m.id == current.id:
            continue
        if isinstance(m, HumanMessage):
            try:
                question = question_of(m)
            except ValueError:
                continue
            attached = f" (attached: {len(question.about)})" if question.about else ""
            lines.append(f"Person{attached}: {question.words[:HISTORY_QUESTION_CHARS]}")
        elif isinstance(m, AIMessage) and isinstance(m.content, str) and m.content:
            lines.append(f"You: {m.content[:HISTORY_ANSWER_CHARS]}")
    lines = lines[-2 * HISTORY_TURNS :]
    if not lines:
        return ""
    return (
        "\n\nEarlier in this chat, oldest first. It tells you what the person means "
        '("it", "try again", "and the other one"). It is never a source: say only what '
        "was read for this message.\n" + "\n".join(lines)
    )


def _earlier(earlier: list[Question]) -> str:
    """The person's latest earlier questions by handle, for asked_before and asked_again
    (R16). Their words, never a source."""
    if not earlier:
        return ""
    first = max(1, len(earlier) - ASKED_LIST + 1)
    lines = [
        f"{earlier_handle(n)}: {earlier[n - 1].words[:HISTORY_QUESTION_CHARS]}"
        for n in range(first, len(earlier) + 1)
    ]
    return (
        "\n\nThe person's earlier questions in this chat, oldest first, by handle. Only "
        "for asked_before and asked_again:\n" + "\n".join(lines)
    )


def _ask_again(
    deps: Deps,
    state: AgentState,
    config: RunnableConfig,
    message: HumanMessage,
    earlier: Question,
    line: Statement,
    tools: list[str],
    seen: int,
    blocked: list[list[str]],
    steps: Steps,
) -> Json:
    """An earlier question asked again (R16): its attached things read now and answered
    as that question was, under code's line saying so. The earlier question is put to
    `answer` as if it were new; it is never kept in the thread."""
    again = HumanMessage(
        earlier.words,
        id=f"{message.id}-again",
        additional_kwargs={"question": earlier.model_dump(mode="json"), "again": True},
    )
    out = answer(deps, {**state, "messages": [*state["messages"], again]}, config)
    said = Answer.model_validate(out["answer"])
    said.statements.insert(0, line)
    steps.items += out["steps"]
    return {
        **out,
        **finish(said, message, tools + out["tools"], seen, blocked + out["blocked"], steps),
    }


def _read_attached(
    question: Question,
    context: QuestionContext,
    config: RunnableConfig,
    pipelines: list[str] | None = None,
    steering: str | None = None,
) -> list[Any]:
    """Read everything attached before the model starts, as if the model had asked: one
    model turn fewer. Then the pipelines those sections are in, and the first sections'
    context. Raises StoreError."""
    first = to_read(question, steering)
    ids = first + [p for p in pipelines or [] if p not in first]
    if not ids:
        return []
    sections = list(
        dict.fromkeys(
            section
            for i in question.about
            if (
                section := i.id
                if i.kind == "section"
                else i.on.sectionId
                if i.kind in ("claim", "citation") and i.on
                else None
            )
        )
    )
    calls: list[ToolCall] = [
        ToolCall(name="read_feature", args={"feature_id": fid}, id=f"read_{n}", type="tool_call")
        for n, fid in enumerate(ids)
    ] + [
        ToolCall(name="read_context", args={"section_id": fid}, id=f"context_{n}", type="tool_call")
        for n, fid in enumerate(sections[:CONTEXT_FOR])
    ]
    if len(sections) > 1:
        # Several sections: what they share and where they differ, worked out once.
        calls.append(
            ToolCall(
                name="sections_together",
                args={"section_ids": sections},
                id="together_0",
                type="tool_call",
            )
        )
    # An attached pipeline: its sections, counted and taken together, worked out once.
    calls += [
        ToolCall(
            name="pipeline_sections",
            args={"pipeline_id": i.id},
            id=f"members_{n}",
            type="tool_call",
        )
        for n, i in enumerate(question.about)
        if i.kind == "pipeline" and i.id
    ]
    results = [run_tool(BY_NAME[call["name"]], call, context, config) for call in calls]
    return [AIMessage(content="", tool_calls=calls), *results]


def _texts(value: object) -> list[str]:
    """The text items of a list an artifact holds; nothing when it holds none."""
    return (
        [v for v in cast(list[object], value) if isinstance(v, str)]
        if isinstance(value, list)
        else []
    )


def widgets_named(draft: Draft | None, artifacts: list[Json]) -> list[Statement]:
    """Every widget this turn's tools built, drawn by code from its tool's artifact, so
    the model never writes one (KTD2). The ones the draft names (W1) come first, in the
    order named; the rest follow in the order the tools ran. The model naming a handle
    only orders it: a gap table or a count it left unnamed is still drawn (the owner,
    2026-12-14: "Which sections have no owner?" came back as text alone). A handle
    named twice, or the same widget built twice, is drawn once; a handle no tool built
    draws nothing. A set `show` drew again is drawn only as `show` drew it."""
    replaced = {h for a in artifacts for h in _texts(a.get("replaces"))}
    drawn: dict[str, Json] = {
        h: w for a in artifacts for h, w in object_in(a, "widgets").items() if h not in replaced
    }
    named = [
        ref.id.strip().upper()
        for statement in (draft.statements if draft is not None else [])
        for ref in statement.refs
        if ref.type == "worked_out"
    ]
    out: list[Statement] = []
    shown: set[str] = set()
    for handle in dict.fromkeys([*named, *drawn]):
        if handle in drawn:
            spec = WidgetSpec.model_validate(drawn[handle])
            # The same count asked again has a new handle but the same widget id (its
            # content's hash): drawn once, where it first comes.
            if spec.id not in shown:
                shown.add(spec.id)
                out.append(Statement(kind="widget", text=spec.title, widget=spec))
    return out


def titled(drawn: list[Statement], artifacts: list[Json], read: Read) -> list[Statement]:
    """A widget the model designed keeps its title only when the title passes the check
    the model's prose passes (every number and name read this turn); otherwise code's
    own title stands, and nothing unchecked reaches the screen (plan 2026-12-15-001)."""
    own: dict[str, str] = {i: t for a in artifacts for i, t in object_in(a, "titles").items()}
    out: list[Statement] = []
    for statement in drawn:
        spec = statement.widget
        if spec is not None and spec.id in own and prose.problems(spec.title, read):
            spec = spec.model_copy(update={"title": own[spec.id]})
            statement = statement.model_copy(update={"widget": spec, "text": spec.title})
        out.append(statement)
    return out


def _widget_of_the_set(kind: str, artifacts: list[Json]) -> list[Statement]:
    """What comes under a change the person told Studio to make. A filter: nothing, its
    own widget is the answer. A selection: only the widget of the search that found the
    set (a gap's table: the set made, and what is in it), never the counts and searches
    the model ran on its way (the owner, 2026-12-14: a filter came with two tables and
    two count charts)."""
    if kind == "filter":
        return []
    made = next((a for a in reversed(artifacts) if a.get("found")), None)
    return widgets_named(None, [made]) if made is not None else []


# Sections whose card is drawn under one answer; more are answered in words.
CARDS = 3


def section_cards(
    words: str, network: str | None, artifacts: list[Json]
) -> tuple[list[Statement], Json]:
    """The card of each section read for this question (Figma `122:140`), when the person
    asks what store holds about it as a whole; none for a question about one fact. Each
    card whose facts leave one Unknown that cite looks for offers "Search for" it, a next
    step kept by id like any other: a press brings the search card and spends nothing."""
    if not read_flow.asks_whole(words):
        return [], {}
    entry = cite_network(network)
    searchable = entry.facts if entry is not None else ()
    cards: dict[str, Json] = {
        section: card for a in artifacts for section, card in object_in(a, "cards").items()
    }
    out: list[Statement] = []
    kept: Json = {}
    for section, card in list(cards.items())[:CARDS]:
        widget = WidgetSpec.model_validate(card["widget"])
        key = next((k for k in card["unknown"] if k in searchable), None)
        if key is not None:
            way = next_steps.search_way(section, key)
            widget = section_card.with_search(widget, key, way.id)
            kept[way.id] = next_steps.kept_way(way)
        out.append(Statement(kind="widget", text=widget.title, widget=widget))
    return out, kept


def fact_histories(words: str, network: str | None, artifacts: list[Json]) -> list[Statement]:
    """Who changed one fact of each section read for this question (Figma `128:429`), when
    the person asks it ("who set the owner?"); none for a question about what holds now.
    A section whose fact was never claimed has none: the answer says so in words."""
    key = read_flow.asks_history(words, network)
    if key is None:
        return []
    read: dict[str, list[Json]] = {}
    for artifact in artifacts:
        features = objects_in(artifact, "features")
        if features and features[0].get("kind") == "section":
            read.setdefault(str(features[0]["id"]), features)
    out: list[Statement] = []
    for features in list(read.values())[:CARDS]:
        widget = fact_history.fact_history(features, key)
        if widget is not None:
            out.append(Statement(kind="widget", text=widget.title, widget=widget))
    return out


def _all_gone(question: Question, artifacts: list[Json]) -> bool:
    """Every attached section or pipeline is one store no longer has. A claim or citation
    has no read of its own: it is found on its section."""
    attached = [i.id for i in question.about if i.id and i.kind in ("section", "pipeline")]
    gone = {a["not_found"] for a in artifacts if "not_found" in a}
    return bool(attached) and set(attached) <= gone


def _point_unknowns_at_the_attached_thing(draft: Draft, question: Question, read: Read) -> None:
    """An unknown is about the one thing attached. When the model left out which, code
    names it: the attached section or pipeline, if it was read. The check still decides
    whether store really holds nothing there."""
    attached = [i.id for i in question.about if i.kind in ("section", "pipeline") and i.id]
    if len(attached) != 1 or attached[0] not in read.features:
        return
    for statement in draft.statements:
        if statement.kind == "unknown" and not any(r.type == "feature" for r in statement.refs):
            taken = {r.key for r in statement.refs}
            key = next(k for k in ("attached", "attached_1", "attached_2") if k not in taken)
            statement.refs.append(DraftRef(key=key, type="feature", id=attached[0]))


# What a model's failure is said as (src/clients/model_errors.py).
_MODEL_LINES = {
    "no_access": "model_no_access",
    "timed_out": "model_timed_out",
    "busy": "model_busy",
}


def _passes(error: Exception) -> bool:
    """A model error worth one more try: the connection dropped or timed out, or the
    model was rate-limited, overloaded or failed on its side."""
    import anthropic

    if not model_errors.worth_retrying(error):
        return False  # no access is no access the second time
    if isinstance(error, anthropic.APITimeoutError):
        return False  # the client already waited and retried; once more would double it
    if isinstance(error, anthropic.APIConnectionError):
        return True
    return isinstance(error, anthropic.APIStatusError) and (
        error.status_code == 429 or error.status_code >= 500
    )


def _cut_off(error: Exception) -> bool:
    """The model stopped at its output limit, so its draft is not whole."""
    message = getattr(error, "ai_message", None)
    return getattr(message, "response_metadata", {}).get("stop_reason") == "max_tokens"


def _zoom(deps: Deps, question: Question, place: str, message: HumanMessage, seen: int) -> Json:
    """Move the map where the person said. No model; store is read only for a town
    whose name is in several states."""
    from src.worked_out import network

    def sections():
        return network.sections_of(deps.store.sections(network=question.network).rows)

    try:
        statement = view_flow.zoom(question, place, sections)
    except StoreError as error:
        return finish(
            failure(STORE_FAILURES.get(error.kind, "store_unreachable")), message, [], seen
        )
    return finish(Answer(statements=[statement]), message, [], seen)


def answer(deps: Deps, state: AgentState, config: RunnableConfig) -> Json:
    store, cite = deps.store, deps.cite
    seen = len(state["messages"])
    cite_state = object_in(state, "cite")
    steering = cite_flow.latest_section(cite_state) if cite is not None else None
    message = last_message(state)
    # What `read` fetched for this question, if this process ran it: taken at once,
    # so an early return leaves nothing behind.
    taken = deps.prefetched.pop(message.id, None) if message is not None and message.id else None
    if message is None:
        return finish(failure("check_failed"), message, [], seen)
    try:
        question = question_of(message)
    except ValueError as error:
        blocked = [[f"the question is not one Studio sends: {str(error)[:300]}"]]
        return finish(failure("check_failed"), message, [], seen, blocked)
    if len(question.words) > MAX_QUESTION_CHARS:
        blocked = [[f"the question is longer than {MAX_QUESTION_CHARS} characters"]]
        return finish(failure("check_failed"), message, [], seen, blocked)
    if question.network not in NETWORKS:
        # One network for everything: no read across all of them (plan 003, phase 1).
        blocked = [[f"the question names no network store has: {question.network!r}"[:300]]]
        return finish(failure("network_unknown"), message, [], seen, blocked)
    request = change_flow.read_request(question.words)
    if request is not None:
        # A change asked for in words: code's card, made by Studio on Approve (D1, D4).
        return change_offer(deps, question, request, message, taken, seen)
    if change_flow.asks_to_decide(question.words):
        # Deciding what a tool proposed is a person's, in the inbox (R12).
        line = Statement(kind="refusal", text=change_flow.LINES["person_decides"])
        return finish(Answer(statements=[line]), message, [], seen)
    # What code reads of the view with no model (clear, zoom, open, colour, group,
    # choose, style), before a change to the data is refused. Select and filter are the
    # model's (find_sections' `then`).
    intent = view_flow.read_intent(question.words)
    if intent is not None and intent.kind == "zoom":
        return _zoom(deps, question, intent.place, message, seen)
    if intent is not None and intent.kind == "look":
        return finish(Answer(statements=[view_flow.look(question, intent)]), message, [], seen)
    if intent is not None and intent.kind == "clear":
        return finish(Answer(statements=[view_flow.clear()]), message, [], seen)
    if intent is not None and intent.kind in ("choose", "group", "style", "colour", "colour_by"):
        statement = (
            view_flow.choose(question, intent)
            if intent.kind == "choose"
            else view_flow.group(intent)
            if intent.kind == "group"
            else view_flow.style(question, intent)
            if intent.kind == "style"
            else view_flow.colour(question, intent)
        )
        return finish(Answer(statements=[statement]), message, [], seen)
    if change_flow.sounds_like_a_change(question.words) or view_flow.changes_the_data(
        question.words
    ):
        # A change code could not read: a fixed line, never a wrong card (R9).
        line = Statement(kind="refusal", text=change_flow.cannot_read(question.network))
        return finish(Answer(statements=[line]), message, [], seen)
    if cite_state.get("findings") and _PROPOSE_WORDS.search(question.words):
        # A go-ahead is a button, never words (plan D6).
        line = Statement(kind="refusal", text=cite_flow.CITE_LINES["propose_words"])
        return finish(Answer(statements=[line]), message, [], seen)
    # An earlier question asked again lists none: it is answered as it was asked.
    earlier = (
        []
        if message.additional_kwargs.get("again")
        else earlier_questions(state["messages"], message)
    )
    if len(question.about) > MAX_ATTACHED:
        # Nothing is read: a change asked in words has its own limit, checked above.
        blocked = [[f"{len(question.about)} things attached, over {MAX_ATTACHED}"]]
        return finish(failure("too_many_attached"), message, [], seen, blocked)
    if question.about:
        steering = None
    # A follow-up: nothing attached and no search to steer, so the things of the
    # last question are read again and the question is asked of them (B32).
    carried = [] if question.about or steering else carried_from(state["messages"], message)
    if carried:
        question = question.model_copy(update={"about": carried})

    tools: list[str] = []
    artifacts: list[Json] = []
    blocked: list[list[str]] = []
    steps = Steps(_stream_writer())
    steps.start("Reading the data", phase="thinking")
    reader = (
        taken
        if taken is not None and not steering and not carried
        else Prefetched(store, to_read(question, steering))
    )
    context = QuestionContext(reader, network=question.network, steps=steps)
    try:
        first_reads = _read_attached(question, context, config, reader.pipelines, steering)
    except StoreError as error:
        return finish(
            failure(STORE_FAILURES.get(error.kind, "store_unreachable")),
            message,
            [],
            seen,
            steps=steps,
        )
    tools += [c["name"] for m in first_reads[:1] for c in m.tool_calls]
    artifacts += [m.artifact for m in first_reads if isinstance(m, ToolMessage) and m.artifact]
    steps.items.clear()  # "Reading the data" becomes what was read
    steps.reads(artifacts, {i.id for i in question.about if i.id})
    # Nothing attached is left in store: the answer is fixed, no model needed.
    if _all_gone(question, artifacts):
        answer_ = Answer(statements=[Statement(kind="failure", text=FIXED_LINES["not_found"])])
        return finish(answer_, message, tools, seen, steps=steps)
    names = {
        a["features"][0]["id"]: feature_name(a["features"][0])
        for a in artifacts
        if a.get("features")
    }
    shown = {"id": steering, "name": names.get(steering, "a section")} if steering else None
    prompt = (
        _prompt(question, shown, carried=bool(carried))
        + view_flow.note_for(question)
        + (cite_flow.so_far(cite_state, names) if cite is not None else "")
        + _history(state["messages"], message)
        + _earlier(earlier)
    )
    messages: list[Any] = [HumanMessage(prompt), *first_reads]
    retried = False
    for attempt in range(2):
        # Before the first tool is chosen the Agent is thinking (Figma `127:248`).
        steps.start(
            "Writing the answer" if attempt == 0 else "Writing the answer again",
            phase="thinking" if attempt == 0 else None,
        )
        try:
            try:
                result = deps.loop.invoke({"messages": messages}, config, context=context)
            except Exception as error:
                if retried or not _passes(error):
                    raise
                # Once per question. Nothing from the failed try counts as already
                # read; the handles stay, so C1 still means C1.
                retried = True
                context = context.fresh()
                result = deps.loop.invoke({"messages": messages}, config, context=context)
        except StoreError as error:
            return finish(
                failure(STORE_FAILURES.get(error.kind, "store_unreachable")),
                message,
                tools,
                seen,
                steps=steps,
            )
        except Exception as error:  # noqa: BLE001 - the model or its output failed: say so
            if _cut_off(error):
                # Too long for the output limit: the same size would be cut off again.
                blocked.append(["the answer was cut off at the output limit (max_tokens)"])
                return finish(failure("check_failed"), message, tools, seen, blocked, steps=steps)
            blocked.append([f"the run failed: {type(error).__name__}: {str(error)[:300]}"])
            line = _MODEL_LINES.get(model_errors.kind_of(error), "model_failed")
            return finish(failure(line), message, tools, seen, blocked, steps=steps)
        steps.drop_live()
        run = result["messages"][len(messages) :]
        tools += [c["name"] for m in run if isinstance(m, AIMessage) for c in m.tool_calls]
        run_artifacts = [m.artifact for m in run if isinstance(m, ToolMessage) and m.artifact]
        artifacts += run_artifacts

        if _all_gone(question, artifacts):
            answer_ = Answer(statements=[Statement(kind="failure", text=FIXED_LINES["not_found"])])
            return finish(answer_, message, tools, seen, steps=steps)

        filtered = view_flow.filters_set(run_artifacts)
        if filtered is not None:
            # The filters named straight from the catalogue: the whole answer, nothing
            # read (set_filters); the loop ended there (told_ends_the_loop).
            steps.reads(run_artifacts, set())
            return finish(Answer(statements=[filtered]), message, tools, seen, blocked, steps)
        found = view_flow.latest_found(artifacts)
        told_to = view_flow.told_by(artifacts)
        if told_to is not None and found is not None:
            # Told to (the model read it from the words, as find_sections' `then`), and
            # a rule found the set: the change is the whole answer, and Studio words it.
            # The loop ended at the set (told_ends_the_loop): no sentence was written.
            steps.reads(run_artifacts, set())
            change = view_flow.told_change(found, told_to)
            told = [change, *_widget_of_the_set(told_to.kind, artifacts)]
            return finish(Answer(statements=told), message, tools, seen, blocked, steps)

        steps.start("Checking the answer")
        draft = result.get("structured_response")
        read = reads_from(artifacts)
        read.findings = object_in(cite_state, "findings")
        read.asked_about = to_read(question, steering)
        read.words = question.words
        read.earlier = [q.words for q in earlier]
        if isinstance(draft, Draft):
            for statement in draft.statements:
                for ref in statement.refs:
                    if ref.type == "claim":
                        ref.id = context.handles.resolve(ref.id)
            _point_unknowns_at_the_attached_thing(draft, question, read)
        rendered: Answer | None = None
        if not isinstance(draft, Draft):
            problems = ["no answer in the required shape"]
        else:
            try:
                rendered = render(draft, read)
                problems = problems_of(draft, rendered, read)
            except Unfillable as error:
                problems = [str(error)]
            except Exception as error:  # noqa: BLE001 - a bug here must not show an answer
                problems = [f"the answer could not be checked: {type(error).__name__}"]
        if rendered is not None and not problems:
            if rendered.statements and rendered.statements[0].kind == "asked_again":
                [statement] = draft.statements  # checked: it is the whole answer
                again = earlier[which_earlier(statement.value, read.earlier)]
                line = rendered.statements[0]
                return _ask_again(
                    deps, state, config, message, again, line, tools, seen, blocked, steps
                )
            # Checked: now, and only now, a tracer's name goes in (never to the model).
            rendered = name_tracers(rendered, deps.store)
            if carried and any(st.refs for st in rendered.statements):
                # The answer rests on what was carried: say which things.
                rendered.carried = [
                    Ref(type="feature", id=fid, label=feature_name(read.features[fid]))
                    for fid in dict.fromkeys(to_read(question))
                    if fid in read.features
                ]
            if cite is not None and any(
                st.kind == "citation_request" for st in rendered.statements
            ):
                return with_search(
                    deps, state, draft, rendered, read, message, tools, seen, blocked, steps
                )
            rendered = say_once(rendered)
            if any(st.kind in (*FIXED, *ASKED) for st in rendered.statements):
                return finish(rendered, message, tools, seen, blocked, steps=steps)
            # What can be done next, as buttons; nothing spends until one is pressed.
            rendered, ways = next_steps.add_ways(rendered, read)
            drawn = titled(widgets_named(draft, artifacts), artifacts, read)
            cards, card_ways = section_cards(question.words, question.network, artifacts)
            ways = {**ways, **card_ways}
            histories = fact_histories(question.words, question.network, artifacts)
            rendered.statements += cards + histories + drawn
            # A widget with its own Select takes the set: no second button for it.
            selects = any(w.widget and w.widget.sets for w in drawn)
            if (
                found is not None
                and not selects
                and (change := view_flow.offered_change(found, to_read(question)))
            ):
                # Asked: the same set as a button. Nothing moves until it is pressed.
                rendered.statements.append(change)
            out = finish(rendered, message, tools, seen, blocked, steps=steps)
            if ways:
                out["cite"] = {**cite_state, "ways": {**object_in(cite_state, "ways"), **ways}}
            return out
        blocked.append(
            [
                *problems,
                "draft: "
                + (draft.model_dump_json() if isinstance(draft, Draft) else repr(draft))[:1500],
            ]
        )
        if attempt == 0:
            messages = [
                *result["messages"],
                HumanMessage(RETRY.format(problems="\n".join(f"- {p}" for p in problems))),
            ]
    return finish(failure("check_failed"), message, tools, seen, blocked, steps=steps)
