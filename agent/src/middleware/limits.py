"""What wraps the model loop of one question: its limits and prompt caching."""

from collections.abc import Callable, Sequence
from typing import Any, cast

from langchain.agents.middleware import (
    AgentMiddleware,
    AgentState,
    ModelCallLimitMiddleware,
    ModelRequest,
    ModelResponse,
    ToolCallLimitMiddleware,
    before_model,
    wrap_model_call,
    wrap_tool_call,
)
from langchain.agents.middleware.types import ToolCallRequest
from langchain_anthropic.middleware import AnthropicPromptCachingMiddleware
from langchain_core.messages import AIMessage, AnyMessage, BaseMessage, ToolCall, ToolMessage
from langgraph.runtime import Runtime
from langgraph.types import Command

from src.config import ANSWER_NEXT, MODEL_CALLS, REPEAT, TOOL_CALLS
from src.json_types import Json


def loop_middleware() -> list[AgentMiddleware[Any, Any, Any]]:
    """The system prompt and the tools are the same for every question, and each call of
    a loop repeats the one before: cached, they are read at a tenth of the price. A model
    that is not Anthropic's (a test's fake) runs uncached."""
    return [
        # A question is a handful of model calls at most. On 2026-11-22 a loop with no
        # limit made about 370 calls in ten minutes: never again. Past the tool limit a
        # call is refused and the model answers from what it has read; at the model
        # limit the loop ends, and the question gets the fixed "could not answer" line.
        ModelCallLimitMiddleware(run_limit=MODEL_CALLS, exit_behavior="end"),
        ToolCallLimitMiddleware(run_limit=TOOL_CALLS, exit_behavior="continue"),
        answer_at_the_tool_limit,
        answer_after_only_repeats,
        answer_after_a_drawing,
        answer_after_words,
        told_ends_the_loop,
        AnthropicPromptCachingMiddleware(unsupported_model_behavior="ignore"),
    ]


# Anthropic's way to say no tool may be called this turn.
NO_TOOLS = {"type": "none"}


@wrap_model_call
def answer_at_the_tool_limit(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    """Past the tool limit the model may call no tool, so its next call is the answer.
    Live (2026-12-06), told "Do not make additional tool calls", Sonnet asked for more
    until the model limit ended the loop with no draft, on every question that read past
    the limit: the first of the two tries was always lost. The tools stay declared: the
    API refuses a request whose messages hold tool calls and that declares no tools.
    `tool_choice` goes in the model settings, since the draft's structured output binds
    the tools with those and not with the request's own `tool_choice`."""
    counts: dict[str, int] = request.state.get("run_tool_call_count") or {}
    used = counts.get("__all__", 0)
    if used >= TOOL_CALLS:
        request = request.override(
            model_settings={**request.model_settings, "tool_choice": NO_TOOLS}
        )
    return handler(request)


def _just_answered(messages: Sequence[AnyMessage]) -> list[ToolMessage]:
    """The results of the model's latest calls, the last one first."""
    results: list[ToolMessage] = []
    for message in reversed(messages):
        if isinstance(message, AIMessage):
            break
        if isinstance(message, ToolMessage):
            results.append(message)
    return results


@wrap_model_call
def answer_after_only_repeats(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    """A turn whose every call repeated one already made (a read of what was read, a
    widget already drawn) added nothing, so the model may call no tool and its next call
    is the answer. Live (2026-12-20), told so in the tool's reply, it asked again: up to
    twelve reads of one section, four drawings of one table."""
    results = _just_answered(request.state["messages"])
    artifacts: list[Json] = [
        cast("Json", m.artifact) if isinstance(m.artifact, dict) else {} for m in results
    ]
    if artifacts and all(a.get(REPEAT) for a in artifacts):
        request = request.override(
            model_settings={**request.model_settings, "tool_choice": NO_TOOLS}
        )
    return handler(request)


LOOKUPS = frozenset(
    ["find_sections", "find_lines", "line_sections", "sections_together", "waiting_claims"]
)


@wrap_tool_call
def read_once(
    request: ToolCallRequest, handler: Callable[[ToolCallRequest], ToolMessage | Command[Any]]
) -> ToolMessage | Command[Any]:
    """The same lookup made again, word for word, reads nothing: its result stands above.
    Live (2026-12-27) one count was asked for three times in a row. A change made beside
    a question says it is made: live, one filter was set twice."""
    call = request.tool_call
    if call["name"] in LOOKUPS and _made_before(request.state["messages"], call):
        return ToolMessage(
            "You already made this call: its result is above and is whole. Answer from it.",
            tool_call_id=call["id"] or "",
            name=call["name"],
            artifact={REPEAT: True},
        )
    done = handler(request)
    if not isinstance(done, ToolMessage) or not isinstance(done.artifact, dict):
        return done
    if call["args"].get("also_asked") and _changes(cast("Json", done.artifact)):
        return done.model_copy(update={"content": f"{done.content} {MADE}"})
    return done


MADE = "That change is made: never call it again. Now answer what else was asked."


def _changes(artifact: Json) -> bool:
    return bool(artifact.get("screen") or artifact.get("set_filters"))


def _made_before(messages: Sequence[AnyMessage], call: ToolCall) -> bool:
    answered = {m.tool_call_id for m in messages if isinstance(m, ToolMessage) and m.artifact}
    return any(
        made["name"] == call["name"] and made["args"] == call["args"] and made["id"] in answered
        for m in messages
        if isinstance(m, AIMessage)
        for made in m.tool_calls
    )


@wrap_model_call
def answer_after_a_drawing(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    results = _just_answered(request.state["messages"])
    drew = [
        bool(m.artifact)
        if m.name == "show"
        else m.name == "waiting_claims" and "widgets" in cast("Json", m.artifact or {})
        for m in results
    ]
    if drew and all(drew):
        request = request.override(
            model_settings={**request.model_settings, "tool_choice": NO_TOOLS}
        )
    return handler(request)


@wrap_model_call
def answer_after_words(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    """A lookup answered in words (a count, what is near, which lines) is followed by the
    answer, unless the call said more follows (`after`). Beside it in the same step a
    change to the screen or a drawing may stand. Live (2026-12-27) the model went on to
    another call after 10 of 10 such lookups, and answered rightly 6 of 6 times when it
    could not."""
    results = _just_answered(request.state["messages"])
    made = [(m, cast("Json", m.artifact) if isinstance(m.artifact, dict) else {}) for m in results]
    words = [bool(a.get(ANSWER_NEXT)) for _, a in made]
    beside = [_changes(a) or (m.name == "show" and bool(a)) for m, a in made]
    if any(words) and all(w or b for w, b in zip(words, beside, strict=True)):
        request = request.override(
            model_settings={**request.model_settings, "tool_choice": NO_TOOLS}
        )
    return handler(request)


def also_asked(messages: Sequence[BaseMessage]) -> bool:
    """Whether a change was called with `also_asked`: the message asks a question too. Read
    from the calls, since a refused one leaves no artifact."""
    return any(
        call["args"].get("also_asked")
        for message in messages
        if isinstance(message, AIMessage)
        for call in message.tool_calls
    )


@before_model(can_jump_to=["end"])
def told_ends_the_loop(state: AgentState[Any], runtime: Runtime[Any]) -> dict[str, Any] | None:
    """Told to change the screen, and find_sections found the set (`then`), or
    set_filters named the filters, or a screen tool the change: it is the whole answer,
    built by code, so the model is not called again for a sentence nobody reads (plan
    2026-12-14-002, U2, U3). Not while one of the calls just made was refused: the model
    puts that one right first, and the changes already named are kept. Not either when the message
    also asks a question: the model answers it next."""
    del runtime
    if any(not m.artifact for m in _just_answered(state["messages"])):
        return None
    artifacts: list[Json] = [
        cast("Json", m.artifact)  # a tool's artifact is the Json it returned
        for m in state["messages"]
        if isinstance(m, ToolMessage) and isinstance(m.artifact, dict)
    ]
    told = any(
        (a.get("then") and a.get("found")) or a.get("set_filters") or a.get("screen")
        for a in artifacts
    )
    asked = also_asked(state["messages"])
    return {"jump_to": "end"} if told and not asked else None
