"""Taking a question in, and where it goes next."""

from src.agent.question import last_message, question_of
from src.agent.state import AgentState
from src.clients.store_client import object_in
from src.json_types import Json


def start_turn(state: AgentState) -> Json:
    """Make the thread ready for one question: the previous turn's answer is cleared, so it
    can never be shown against a new question."""
    # A search still marked running when a new question comes in was stopped.
    cite = object_in(state, "cite")
    runs = list(cite.get("runs") or [])
    stopped = {}
    if runs and runs[-1].get("outcome") == "running":
        runs[-1] = {**runs[-1], "outcome": "stopped before it finished"}
        stopped = {"cite": {**cite, "runs": runs}}
    return {
        **stopped,
        "answer": None,
        "answers": None,
        "tools": [],
        "blocked": [],
        "steps": [],
        "cite_job": None,
        "flags": [],
    }


def route_question(state: AgentState) -> str:
    """A question goes to `generate_reply`; a button press to its own node."""
    message = last_message(state)
    try:
        question = question_of(message) if message is not None else None
    except ValueError:
        return "generate_reply"
    if question is None or question.action is None:
        return "generate_reply"
    return question.action.kind  # propose, search, outcome, fresh_start or way
