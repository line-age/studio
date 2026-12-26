"""What code answers from the words alone, with no model: a change to the data, a change to
the screen, and words that go with a button."""

import re

from langchain_core.messages import HumanMessage

from src.agent.deps import Deps
from src.agent.generate.change import change_offer
from src.agent.generate.screen import screen_change
from src.agent.reply import finish
from src.answer.schemas import Answer, Question, Statement
from src.clients.store_client import object_in
from src.flows import change_flow, cite_flow, view_flow
from src.json_types import Json

_PROPOSE_WORDS = re.compile(
    r"\b(propose|proposing|save|add)\b.*\b(it|this|that|them|finding)\b", re.IGNORECASE
)


def answered_by_code(
    deps: Deps,
    question: Question,
    message: HumanMessage,
    cite_state: Json,
) -> Json | None:
    """The reply to words code reads by itself; None when they are for the model."""

    def say(statement: Statement) -> Json:
        return finish(Answer(statements=[statement]), message, [])

    parts = view_flow.several(question.words)
    if parts:
        if _about_the_data(question.words, parts):
            # Read whole, its value would hold the other commands: never a wrong card (R9).
            return say(Statement(kind="refusal", text=change_flow.LINES["change_alone"]))
    elif (reply := _one_thing(deps, question, message)) is not None:
        return reply
    if object_in(cite_state, "findings") and _PROPOSE_WORDS.search(question.words):
        # A go-ahead is a button, never words (plan D6).
        return say(Statement(kind="refusal", text=cite_flow.CITE_LINES["propose_words"]))
    return None


def _one_thing(deps: Deps, question: Question, message: HumanMessage) -> Json | None:
    """The reply to one thing told, a change to the data or to the screen."""

    def say(statement: Statement) -> Json:
        return finish(Answer(statements=[statement]), message, [])

    request = change_flow.read_request(question.words)
    if request is not None:
        # A change asked for in words: code's card, made by Studio on Approve (D1, D4).
        return change_offer(deps, question, request, message)
    if change_flow.asks_to_decide(question.words):
        # Deciding what a tool proposed is a person's, in the inbox (R12).
        return say(Statement(kind="refusal", text=change_flow.LINES["person_decides"]))
    # What code reads of the view with no model (clear, zoom, open, colour, group,
    # choose, style), before a change to the data is refused. Select and filter are the
    # model's (find_sections' `then`).
    intent = view_flow.read_intent(question.words)
    if intent is not None:
        return finish(screen_change(deps, question, intent), message, [])
    if change_flow.sounds_like_a_change(question.words) or view_flow.changes_the_data(
        question.words
    ):
        # A change code could not read: a fixed line, never a wrong card (R9).
        return say(Statement(kind="refusal", text=change_flow.cannot_read(question.network)))
    return None


_FOR_THE_SCREEN = re.compile(
    r"^(?:colou?r|paint|zoom|filter|show|hide|unhide|select|highlight|list|clear)\b"
    r"|\b(?:off|from)\s+the\s+map\b|\bselection\b"
    r"|^(?:remove|drop|take|move|turn|reset|choose|go|open)\b(?!.*line\b)"
    r".*\b(?:filters?|grouping|table|map)\b",
    re.IGNORECASE,
)
# A verb of the data after the part's own: "select these and add them to the Alder line".
_THEN_THE_DATA = re.compile(
    r"(?:[,;&.]|\band\b|\bthen\b)\s*(?:(?:and|then|also|please)\s+)*"
    r"(?:add|set|rename|call|name|put|join|merge|combine|propose|accept|reject|approve)\b",
    re.IGNORECASE,
)
_INTO_A_LINE = re.compile(r"^move\s+(?:in)?to\b.*line\b", re.IGNORECASE)


def _about_the_data(words: str, parts: list[str]) -> bool:
    """Whether several things told in one message hold a change to the data."""
    if any(change_flow.read_request(part) is not None for part in parts):
        return True
    if not change_flow.is_a_question(words) and any(map(change_flow.asks_to_decide, parts)):
        return True
    if all(_for_the_screen(part) for part in parts):
        return False
    return any(_changes_the_data(said) for said in (words, *parts))


def _for_the_screen(part: str) -> bool:
    if _INTO_A_LINE.search(part) or _THEN_THE_DATA.search(part):
        return False
    return bool(_FOR_THE_SCREEN.search(part)) or view_flow.read_intent(part) is not None


def _changes_the_data(said: str) -> bool:
    return (
        change_flow.read_request(said) is not None
        or change_flow.sounds_like_a_change(said)
        or view_flow.changes_the_data(said)
    )
