"""Before the model starts: what a question is about is read, and the model's messages are
put together."""

from typing import Any

from langchain_core.messages import AIMessage, HumanMessage, ToolCall, ToolMessage
from langchain_core.runnables import RunnableConfig
from langgraph.config import get_stream_writer

from src.agent.deps import Deps
from src.agent.generate import prompt
from src.agent.generate.turn import Turn
from src.agent.prefetch import Prefetched
from src.agent.question import carried as carried_from
from src.agent.question import earlier_questions, to_read
from src.agent.reply import STORE_FAILURES, Steps
from src.agent.state import AgentState
from src.answer.render import FIXED_LINES, failure, feature_name
from src.answer.schemas import Answer, Question, Statement
from src.clients.store_client import StoreError, object_in
from src.config import CONTEXT_FOR
from src.flows import cite_flow, view_flow
from src.json_types import Json
from src.tools import BY_NAME
from src.tools.question import QuestionContext, run_tool


def prepare(
    deps: Deps,
    state: AgentState,
    config: RunnableConfig,
    message: HumanMessage,
    question: Question,
) -> Turn | Json:
    """The turn, ready for the model; or its reply, when what is attached cannot be read or
    is no longer in store."""
    cite_state = object_in(state, "cite")
    # An earlier question asked again lists none: it is answered as it was asked.
    earlier = (
        []
        if message.additional_kwargs.get("again")
        else earlier_questions(state["messages"], message)
    )
    steps = Steps(get_stream_writer())
    steps.start("Reading the data", phase="thinking")
    steering, reader = _steered(deps, question, cite_state)
    # A follow-up: nothing attached and no search to steer, so the things of the
    # last question are read again and the question is asked of them (B32).
    carried = [] if question.about or steering else carried_from(state["messages"], message)
    if carried:
        question = question.model_copy(update={"about": carried})
    reader = reader or Prefetched(deps.store, to_read(question))
    turn = Turn(
        deps=deps,
        state=state,
        config=config,
        message=message,
        question=question,
        earlier=earlier,
        steering=steering,
        carried=bool(carried),
        cite_state=cite_state,
        steps=steps,
        context=QuestionContext(reader, network=question.network, steps=steps),
    )
    try:
        first_reads = _read_attached(question, turn.context, config, reader.pipelines, steering)
    except StoreError as error:
        return turn.end(failure(STORE_FAILURES.get(error.kind, "store_unreachable")))
    turn.tools += [c["name"] for m in first_reads[:1] for c in m.tool_calls]
    turn.artifacts += [m.artifact for m in first_reads if isinstance(m, ToolMessage) and m.artifact]
    steps.items.clear()  # "Reading the data" becomes what was read
    steps.reads(turn.artifacts, {i.id for i in question.about if i.id})
    # Nothing attached is left in store: the answer is fixed, no model needed.
    if _all_gone(question, turn.artifacts):
        return turn.end(
            Answer(statements=[Statement(kind="failure", text=FIXED_LINES["not_found"])])
        )
    turn.messages = [HumanMessage(_first_message(turn)), *first_reads]
    return turn


def _steered(
    deps: Deps, question: Question, cite_state: Json
) -> tuple[str | None, Prefetched | None]:
    """The section of the latest search, read, when a message with nothing attached is about
    it: never one on another network than the question's."""
    section = cite_flow.latest_section(cite_state)
    if deps.cite is None or question.about or section is None:
        return None, None
    reader = Prefetched(deps.store, [section])
    try:
        network = reader.feature(section).get("network")
    except StoreError:
        network = None  # said when the section is read for the answer
    if network not in (None, question.network):
        return None, None
    return section, reader


def _first_message(turn: Turn) -> str:
    names = {
        a["features"][0]["id"]: feature_name(a["features"][0])
        for a in turn.artifacts
        if a.get("features")
    }
    shown = (
        {"id": turn.steering, "name": names.get(turn.steering, "a section")}
        if turn.steering
        else None
    )
    return (
        prompt.asked(turn.question, shown, carried=turn.carried)
        + view_flow.note_for(turn.question)
        + (cite_flow.so_far(turn.cite_state, names) if turn.deps.cite is not None else "")
        + prompt.history(turn.state["messages"], turn.message)
        + prompt.asked_earlier(turn.earlier)
    )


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


def _all_gone(question: Question, artifacts: list[Json]) -> bool:
    """Every attached section or pipeline is one store no longer has. A claim or citation
    has no read of its own: it is found on its section."""
    attached = [i.id for i in question.about if i.id and i.kind in ("section", "pipeline")]
    gone = {a["not_found"] for a in artifacts if "not_found" in a}
    return bool(attached) and set(attached) <= gone
