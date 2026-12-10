"""Who traced a section, put into its `traced` statement after the answer is checked.

The model picks a `traced` statement for one section and never sees a name: `render.py`
writes the sentence with a slot, and this fills it from store (`StoreClient.tracers`:
the people who asserted the section's accepted route). The name is shown to the person
and kept in the thread; the model's view of earlier turns (`as_text`) never holds it.
"""

from typing import Protocol

from src.answer.render import TRACER_SLOT
from src.answer.schemas import Answer
from src.clients.store_client import StoreError


class Tracers(Protocol):
    """What this reads of store: StoreClient.tracers, or a test's stand-in."""

    def tracers(self, feature_id: str) -> list[str]: ...


def _names(people: list[str]) -> str:
    return people[0] if len(people) == 1 else ", ".join(people[:-1]) + " and " + people[-1]


def name_tracers(answer: Answer, store: Tracers) -> Answer:
    """`answer` with each `traced` statement's slot filled, or saying why it cannot be."""
    for statement in answer.statements:
        if statement.kind != "traced" or TRACER_SLOT not in statement.text:
            continue
        subject = statement.text.split(f" was traced by {TRACER_SLOT}")[0]
        try:
            people = store.tracers(statement.refs[0].id)
        except StoreError:
            statement.text = f"Who traced {subject} could not be read from store just now."
            continue
        statement.text = (
            statement.text.replace(TRACER_SLOT, _names(people))
            if people
            else f"Store does not say who traced {subject}."
        )
    return answer
