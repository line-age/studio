"""The last node of every turn: gather what code noticed and could not handle, write it
to the flags log and onto the traced run. It changes nothing a person sees."""

from typing import Any

from langchain_core.runnables import RunnableConfig

from src.agent import flags
from src.agent.deps import Deps
from src.agent.question import last_message, question_of
from src.agent.state import AgentState
from src.clients.store_client import object_in


def _attached(state: AgentState) -> list[str]:
    message = last_message(state)
    if message is None:
        return []
    try:
        return [item.id for item in question_of(message).about if item.id]
    except ValueError:
        return []


def note_flags(deps: Deps, state: AgentState, config: RunnableConfig) -> dict[str, Any]:
    found = [
        *(state.get("flags") or []),
        *flags.of_blocked(state.get("blocked") or []),
        *flags.of_answer(state.get("answer")),
    ]
    if found:
        flags.tag_run(found)
        flags.write(
            deps.flags_log,
            found,
            thread=object_in(config, "configurable").get("thread_id"),
            question=state.get("answers"),
            attached=_attached(state),
        )
    return {"flags": found}
