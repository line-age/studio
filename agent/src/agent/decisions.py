"""OpenAI's decision model as the `Classifier`: one yes/no question, answered with a
probability and no text."""

from collections.abc import Callable
from typing import Literal

import httpx
from pydantic import BaseModel, Field

from src.agent.classify import Message, Verdict
from src.config import CLASSIFY_SECONDS, CLASSIFY_SURE
from src.prompts.classify import ABOUT_OUR_APP

URL = "https://api.openai.com/v1/decisions"


class _Answer(BaseModel):
    type: Literal["predicate", "refusal"]
    probability: float | None = Field(default=None, ge=0, le=1, strict=True)


class _Decision(BaseModel):
    answers: list[_Answer]


def openai_decisions(
    key: str, model: str, transport: httpx.BaseTransport | None = None
) -> Callable[[Message], Verdict]:
    """One client for every question, so its connection is reused. A call that fails
    raises, and `classify` lets the message through; it is never tried again. The timeout is
    for each part of a call; how long a person waits is `classify`'s to say."""
    client = httpx.Client(
        headers={"Authorization": f"Bearer {key}"},
        timeout=CLASSIFY_SECONDS,
        limits=httpx.Limits(keepalive_expiry=300),
        transport=transport,
    )

    def ask(message: Message) -> Verdict:
        response = client.post(
            URL,
            json={
                "model": model,
                "input": as_input(message),
                "questions": [
                    {"type": "predicate", "name": "about_our_app", "instructions": ABOUT_OUR_APP}
                ],
            },
        )
        response.raise_for_status()
        [answer] = _Decision.model_validate_json(response.content).answers
        if answer.type == "refusal" or answer.probability is None:
            return Verdict(relevant=True, sure=False)
        yes = answer.probability
        return Verdict(relevant=yes >= 0.5, sure=max(yes, 1 - yes) >= CLASSIFY_SURE)

    return ask


def as_input(message: Message) -> str:
    parts = [f"Network on screen: {message.network or 'none'}"]
    if message.attached:
        parts.append(f"Attached: {', '.join(message.attached)}")
    if message.steers_a_search:
        parts.append("The last search in this chat can still be steered by a message.")
    if message.screen:
        parts.append(message.screen)
    if message.recent:
        parts.append("Written before, oldest first:\n" + "\n".join(message.recent))
    parts.append(f"The message to judge:\n{message.words}")
    return "\n\n".join(parts)
