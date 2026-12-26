"""The question a message carries, and what the thread says about it."""

import uuid
from dataclasses import dataclass
from typing import Any

from langchain_core.messages import HumanMessage
from pydantic import ValidationError

from src.agent.state import AgentState
from src.answer.render import failure, refused
from src.answer.schemas import NETWORKS, Action, Answer, MapView, Question
from src.config import MAX_ATTACHED, MAX_QUESTION_CHARS


def _canonical(feature_id: str | None) -> str | None:
    try:
        return str(uuid.UUID(str(feature_id))) if feature_id else feature_id
    except ValueError:
        return feature_id


def question_of(message: HumanMessage) -> Question:
    """The question Studio sent. Raises ValueError if it is not one."""
    raw = message.additional_kwargs.get("question")
    question = Question.model_validate(raw) if raw else Question(words=str(message.content))
    # Where the map is comes beside the question, so an older Agent (whose models
    # forbid a field they do not know) reads the question as before.
    beside = message.additional_kwargs.get("map_view")
    if beside is not None and question.view is not None and question.view.map_view is None:
        # Where the map is only helps: one Studio could not measure (zoomed out past the
        # world's edge) is left out, and the question is still answered.
        try:
            question.view.map_view = MapView.model_validate(beside)
        except ValidationError:
            question.view.map_view = None
    for item in question.about:
        item.id = _canonical(item.id)
        if item.on and item.on.sectionId:
            item.on.sectionId = _canonical(item.on.sectionId)
    return question


@dataclass(frozen=True)
class Refusal:
    answer: Answer
    why: str


def refusal_of(message: HumanMessage | None) -> Refusal | None:
    """Why a typed message cannot be handled, with the line that says so; None when it
    can."""
    if message is None:
        return Refusal(refused("not_a_question"), "no message to answer")
    try:
        question = question_of(message)
    except ValueError as error:
        why = f"the question is not one Studio sends: {str(error)[:300]}"
        return Refusal(refused("not_a_question"), why)
    if not question.words.strip():
        return Refusal(refused("blank"), "the question has no words")
    if len(question.words) > MAX_QUESTION_CHARS:
        why = f"the question is longer than {MAX_QUESTION_CHARS} characters"
        return Refusal(refused("too_long"), why)
    if question.network not in NETWORKS:
        # One network for everything: no read across all of them (plan 003, phase 1).
        why = f"the question names no network store has: {question.network!r}"[:300]
        return Refusal(failure("network_unknown"), why)
    return None


def last_message(state: AgentState) -> HumanMessage | None:
    """The person's latest message in the thread."""
    return next((m for m in reversed(state["messages"]) if isinstance(m, HumanMessage)), None)


def typed(state: AgentState) -> tuple[HumanMessage, Question]:
    """The person's latest message and its question. Only what the guardrails let through
    is asked for here, so a missing one is a bug."""
    message = last_message(state)
    if message is None:
        raise ValueError("a question's node was reached without a question")
    return message, question_of(message)


def pressed(state: AgentState) -> tuple[HumanMessage, Action]:
    """The person's latest message and the button it carries. Only the nodes
    route_question sends a press to call this, so a missing one is a bug."""
    message = last_message(state)
    action = question_of(message).action if message else None
    if message is None or action is None:
        raise ValueError("a button's node was reached without a button pressed")
    return message, action


def to_read(question: Question, steering: str | None = None) -> list[str]:
    """The features to read for what is attached: a section or pipeline itself, a claim's
    or citation's section. Each once, in the order attached. With nothing attached, the
    section the latest search was about (plan D9)."""
    if not question.about and steering:
        return [steering]
    ids: list[str] = []
    for item in question.about:
        fid = item.id if item.kind in ("section", "pipeline") else None
        if item.kind in ("claim", "citation") and item.on and item.on.sectionId:
            fid = item.on.sectionId
        if fid and fid not in ids:
            ids.append(fid)
    return ids


def carried(messages: list[Any], current: HumanMessage) -> list[Any]:
    """What the person's last question was about, when this one has nothing attached: the
    whole attached set of the latest earlier question on the same network that had one;
    nothing when that was too many to read."""
    network = question_of(current).network
    for m in reversed(messages):
        if m.id == current.id or not isinstance(m, HumanMessage):
            continue
        try:
            question = question_of(m)
        except ValueError:
            continue
        if question.about and question.network == network:
            return question.about if len(question.about) <= MAX_ATTACHED else []
    return []


def moved_on(messages: list[Any], current: HumanMessage, section_id: str) -> bool:
    """Whether the person has asked about something else since the search on `section_id`: a
    message with nothing attached is then a follow-up to that, and steers no search."""
    network = question_of(current).network
    for m in reversed(messages):
        if m.id == current.id or not isinstance(m, HumanMessage):
            continue
        try:
            question = question_of(m)
        except ValueError:
            continue
        if question.network != network:
            continue
        if question.action is not None and question.action.kind == "search":
            return False
        if question.about:
            return section_id not in to_read(question)
    return False


def earlier_questions(messages: list[Any], current: HumanMessage) -> list[Question]:
    """The person's questions before this one, oldest first: never a button press, never
    one the guardrails turned away, and never an earlier question asked again (R16), which
    would be counted twice."""
    out: list[Question] = []
    for m in messages:
        if m.id == current.id:
            break
        if not isinstance(m, HumanMessage) or m.additional_kwargs.get("again"):
            continue
        if refusal_of(m) is not None:
            continue
        question = question_of(m)
        if question.action is None:
            out.append(question)
    return out


def people_words(messages: list[Any]) -> list[str]:
    """What the person wrote in this thread: their questions' words, never a reply's."""
    words: list[str] = []
    for m in messages:
        if isinstance(m, HumanMessage):
            try:
                words.append(question_of(m).words)
            except ValueError:
                continue
    return words
