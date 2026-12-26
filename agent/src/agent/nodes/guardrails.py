"""What a typed message must be before anything is read for it. No store, no model."""

from src.agent.question import last_message, refusal_of
from src.agent.reply import finish
from src.agent.state import AgentState
from src.json_types import Json


def guardrails(state: AgentState) -> Json:
    """Answer a message that cannot be handled with its fixed line; let every other one
    through unchanged."""
    message = last_message(state)
    refusal = refusal_of(message)
    if refusal is None:
        return {}
    return finish(refusal.answer, message, [], [[refusal.why]])


def let_through(state: AgentState) -> str:
    return "note_flags" if state.get("answer") else "generate_reply"
