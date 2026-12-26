"""The model's loop, run for one draft; a failure of the model or of store becomes its
fixed line."""

from typing import Any

from langchain_core.messages import AIMessage, BaseMessage, ToolMessage

from src.agent.generate.turn import Ran, Turn
from src.agent.reply import STORE_FAILURES, finish
from src.answer.render import failure, refused
from src.clients import model_errors
from src.clients.store_client import StoreError
from src.json_types import Json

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


def ask_model(turn: Turn, again: bool) -> Ran | Json:
    """What the loop gave, or the turn's reply when it failed or the message is not about our app."""
    # Before the first tool is chosen the Agent is thinking (Figma `127:248`).
    turn.steps.start(
        "Writing the answer again" if again else "Writing the answer",
        phase=None if again else "thinking",
    )
    try:
        result = _run(turn)
    except StoreError as error:
        line = failure(STORE_FAILURES.get(error.kind, "store_unreachable"))
        return finish(line, turn.message, turn.tools, steps=turn.steps)
    except Exception as error:  # noqa: BLE001 - the model or its output failed: say so
        if _cut_off(error):
            # Too long for the output limit: the same size would be cut off again.
            turn.blocked.append(["the answer was cut off at the output limit (max_tokens)"])
            return turn.end(failure("check_failed"))
        turn.blocked.append([f"the run failed: {type(error).__name__}: {str(error)[:300]}"])
        return turn.end(failure(_MODEL_LINES.get(model_errors.kind_of(error), "model_failed")))
    turn.steps.drop_live()
    if turn.context.asked is not None and turn.context.asked.turned_away:
        return finish(refused("unrelated"), turn.message, turn.tools, turn.blocked)
    run = result["messages"][len(turn.messages) :]
    turn.tools += [c["name"] for m in run if isinstance(m, AIMessage) for c in m.tool_calls]
    artifacts = [m.artifact for m in run if isinstance(m, ToolMessage) and m.artifact]
    turn.artifacts += artifacts
    turn.change_refused = _change_refused(run)
    return Ran(result["messages"], result.get("structured_response"), artifacts)


def _change_refused(run: list[BaseMessage]) -> bool:
    """Whether a change named beside a question came back refused and was not put right."""
    beside = {
        call["id"]
        for message in run
        if isinstance(message, AIMessage)
        for call in message.tool_calls
        if call["args"].get("also_asked")
    }
    results = {m.name: m for m in run if isinstance(m, ToolMessage) and m.tool_call_id in beside}
    return any(not m.artifact for m in results.values())


def _run(turn: Turn) -> dict[str, Any]:
    loop, asked = turn.deps.loop, {"messages": turn.messages}
    try:
        return loop.invoke(asked, turn.config, context=turn.context)
    except Exception as error:
        if turn.retried or not _passes(error):
            raise
        # Once per question. Nothing from the failed try counts as already
        # read; the handles stay, so C1 still means C1.
        turn.retried = True
        turn.context = turn.context.fresh()
        return loop.invoke(asked, turn.config, context=turn.context)
