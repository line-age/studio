"""What code answers from the words alone, with no model: a change to the data, a change to
the screen, and words that go with a button."""

import re

from langchain_core.messages import HumanMessage

from src.agent.deps import Deps
from src.agent.generate.change import change_offer
from src.agent.prefetch import Prefetched
from src.agent.reply import STORE_FAILURES, finish
from src.answer.render import failure
from src.answer.schemas import Answer, Question, Statement
from src.clients.store_client import StoreError, object_in
from src.flows import change_flow, cite_flow, view_flow
from src.json_types import Json

_PROPOSE_WORDS = re.compile(
    r"\b(propose|proposing|save|add)\b.*\b(it|this|that|them|finding)\b", re.IGNORECASE
)


def answered_by_code(
    deps: Deps,
    question: Question,
    message: HumanMessage,
    taken: Prefetched | None,
    cite_state: Json,
    seen: int,
) -> Json | None:
    """The reply to words code reads by itself; None when they are for the model."""

    def say(statement: Statement) -> Json:
        return finish(Answer(statements=[statement]), message, [], seen)

    request = change_flow.read_request(question.words)
    if request is not None:
        # A change asked for in words: code's card, made by Studio on Approve (D1, D4).
        return change_offer(deps, question, request, message, taken, seen)
    if change_flow.asks_to_decide(question.words):
        # Deciding what a tool proposed is a person's, in the inbox (R12).
        return say(Statement(kind="refusal", text=change_flow.LINES["person_decides"]))
    # What code reads of the view with no model (clear, zoom, open, colour, group,
    # choose, style), before a change to the data is refused. Select and filter are the
    # model's (find_sections' `then`).
    intent = view_flow.read_intent(question.words)
    if intent is not None and intent.kind == "zoom":
        return _zoom(deps, question, intent.place, message, seen)
    if intent is not None and (statement := _view_change(question, intent)) is not None:
        return say(statement)
    if change_flow.sounds_like_a_change(question.words) or view_flow.changes_the_data(
        question.words
    ):
        # A change code could not read: a fixed line, never a wrong card (R9).
        return say(Statement(kind="refusal", text=change_flow.cannot_read(question.network)))
    if object_in(cite_state, "findings") and _PROPOSE_WORDS.search(question.words):
        # A go-ahead is a button, never words (plan D6).
        return say(Statement(kind="refusal", text=cite_flow.CITE_LINES["propose_words"]))
    return None


def _view_change(question: Question, intent: view_flow.Intent) -> Statement | None:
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
