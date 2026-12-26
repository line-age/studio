"""The step that ends a turn records what code noticed in it and could not handle (`flags`):
in the flags log and on that step's own traced run. It changes nothing a person sees."""

from collections.abc import Callable

from langchain_core.runnables import RunnableConfig

from src.agent import flags
from src.agent.deps import Deps
from src.agent.question import last_message, question_of
from src.agent.state import AgentState
from src.clients.store_client import object_in, objects_in
from src.json_types import Json


def noting(deps: Deps, node: Callable[..., Json], *, config: bool = False):
    """`node`, recording its turn's flags when the turn ends with it: a reply is made and
    no search goes on. `config` when the node takes the run's config too."""
    takes_config = config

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
        if found:
            flags.tag_run(found)
            flags.write(
                deps.flags_log,
                found,
                thread=object_in(config, "configurable").get("thread_id"),
                question=after.get("answers"),
                attached=_attached(state),
            )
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
