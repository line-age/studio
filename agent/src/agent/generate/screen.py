"""A change to the screen as the reply Studio makes it from: the same whether code read it
from the words or the model named it with a tool."""

from src.agent.deps import Deps
from src.agent.reply import STORE_FAILURES
from src.answer.render import failure
from src.answer.schemas import Answer, Question, Statement
from src.clients.store_client import StoreError
from src.flows import view_flow
from src.worked_out import network


def screen_change(deps: Deps, question: Question, intent: view_flow.Intent) -> Answer | None:
    """None for a kind that needs a found set. Store is read only to move the map to a town
    whose name is in several states."""
    if intent.kind == "zoom":
        return _zoom(deps, question, intent.place)
    statement = _statement(question, intent)
    return Answer(statements=[statement]) if statement else None


def _statement(question: Question, intent: view_flow.Intent) -> Statement | None:
    match intent.kind:
        case "look":
            return view_flow.look(question, intent)
        case "clear":
            return view_flow.clear()
        case "choose":
            return view_flow.choose(question, intent)
        case "group":
            return view_flow.group(intent)
        case "style":
            return view_flow.style(question, intent)
        case "colour" | "colour_by":
            return view_flow.colour(question, intent)
        case _:
            return None


def _zoom(deps: Deps, question: Question, place: str) -> Answer:
    def sections():
        return network.sections_of(deps.store.sections(network=question.network).rows)

    try:
        return Answer(statements=[view_flow.zoom(question, place, sections)])
    except StoreError as error:
        return failure(STORE_FAILURES.get(error.kind, "store_unreachable"))
