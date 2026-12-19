"""What the loop tells Studio's working line while it runs (Figma "Agent: working states",
`127:244`): which tool runs, the plan when the model asks for more than one at once, and
reading what came back. It only reports: nothing it does changes what the model is sent
or what a tool returns."""

from collections.abc import Callable
from typing import Any

from langchain.agents.middleware import (
    AgentMiddleware,
    ModelRequest,
    ModelResponse,
    wrap_model_call,
    wrap_tool_call,
)
from langchain.agents.middleware.types import ToolCallRequest
from langchain_core.messages import AIMessage, ToolMessage
from langgraph.types import Command

from src.agent.reply import Steps
from src.answer.widgets import ToolKey
from src.tools import TOOL_KEYS
from src.tools.question import kept_by_this_call


def _steps(runtime: object) -> Steps | None:
    steps = getattr(getattr(runtime, "context", None), "steps", None)
    return steps if isinstance(steps, Steps) else None


@wrap_model_call
def report_model_steps(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    """Back from the tools, the model reads what they gave; asked for more than one tool at
    once, those are the plan."""
    steps = _steps(request.runtime)
    if steps is not None and request.messages and isinstance(request.messages[-1], ToolMessage):
        steps.reading()
    response = handler(request)
    if steps is not None:
        calls: list[tuple[str, ToolKey]] = [
            (call["id"] or "", TOOL_KEYS[call["name"]])
            for message in response.result
            if isinstance(message, AIMessage)
            for call in message.tool_calls
            if call["name"] in TOOL_KEYS
        ]
        if len(calls) > 1:
            steps.planned(calls)
    return response


@wrap_tool_call
def report_tool_steps(
    request: ToolCallRequest,
    handler: Callable[[ToolCallRequest], ToolMessage | Command[Any]],
) -> ToolMessage | Command[Any]:
    """A tool runs, then ends: done; failed when it raised or said it failed; or nothing
    found, when every set it kept for `show` this call is empty (its D handles)."""
    # The runtime's state is typed by LangGraph as dict[Unknown, Unknown]; only its
    # context is read, and `_steps` checks what it finds.
    steps = _steps(request.runtime)  # pyright: ignore[reportUnknownArgumentType, reportUnknownMemberType]
    key = TOOL_KEYS.get(request.tool_call["name"])
    call_id = request.tool_call["id"] or ""
    if steps is None or key is None:
        return handler(request)
    steps.tool_started(call_id, key)
    with kept_by_this_call() as kept:
        try:
            result = handler(request)
        except Exception:
            steps.tool_ended(call_id, failed=True)
            raise
    failed = isinstance(result, ToolMessage) and result.status == "error"
    # Only the sets this call kept: a tool running beside it keeps its own.
    nothing = not failed and bool(kept) and all(not data.ids for data in kept)
    steps.tool_ended(call_id, failed=failed, nothing=nothing)
    return result


def step_middleware() -> list[AgentMiddleware[Any, Any, Any]]:
    """Both, in the order the loop runs them."""
    return [report_model_steps, report_tool_steps]
