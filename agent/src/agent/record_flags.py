"""The step that ends a turn records what code noticed in it and could not handle (`flags`):
in the flags log and on that step's own traced run. It changes nothing a person sees."""

import logging
from collections.abc import Callable

from langchain_core.runnables import RunnableConfig

from src.agent import flags
from src.agent.deps import Deps
from src.agent.question import last_message, question_of
from src.agent.state import AgentState
from src.clients.store_client import object_in, objects_in
from src.json_types import Json

_log = logging.getLogger(__name__)


def recording_flags(deps: Deps, node: Callable[..., Json], *, takes_config: bool = False):
    """`node`, recording its turn's flags when the turn ends with it: a reply is made and
    no search goes on. A failure to record never costs the answer."""

    def run(state: AgentState, config: RunnableConfig) -> Json:
        out = node(state, config) if takes_config else node(state)
        after: Json = {**state, **out}
        if not after.get("answer") or after.get("cite_job"):
            return out
        found = [
            *objects_in(after, "flags"),
            *flags.of_blocked(after.get("blocked") or []),
            *flags.of_answer(after.get("answer")),
        ]
        try:
            flags.tag_run(found)
            flags.write(
                deps.flags_log,
                found,
                thread=object_in(config, "configurable").get("thread_id"),
                question=after.get("answers"),
                attached=_attached(state),
            )
        except Exception as error:  # noqa: BLE001 - the answer is made: keep it
            _log.warning("flags not recorded: %s", type(error).__name__)
        return {**out, "flags": found}

    return run


def _attached(state: AgentState) -> list[str]:
    message = last_message(state)
    if message is None:
        return []
    try:
        return [item.id for item in question_of(message).about if item.id]
    except ValueError:
        return []
