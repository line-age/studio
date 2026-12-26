"""One question while it is answered: what the steps of `generate_reply` read and add to."""

from dataclasses import dataclass, field

from langchain_core.messages import BaseMessage, HumanMessage
from langchain_core.runnables import RunnableConfig

from src.agent.deps import Deps
from src.agent.question import to_read
from src.agent.reply import Steps, finish
from src.agent.state import AgentState
from src.answer.schemas import Answer, Question
from src.json_types import Json
from src.tools.question import QuestionContext


@dataclass
class Turn:
    deps: Deps
    state: AgentState
    config: RunnableConfig
    message: HumanMessage
    question: Question
    earlier: list[Question]
    steering: str | None
    carried: bool
    cite_state: Json
    searches: Json
    steps: Steps
    context: QuestionContext
    messages: list[BaseMessage] = field(default_factory=lambda: list[BaseMessage]())
    tools: list[str] = field(default_factory=lambda: list[str]())
    artifacts: list[Json] = field(default_factory=lambda: list[Json]())
    blocked: list[list[str]] = field(default_factory=lambda: list[list[str]]())
    retried: bool = False
    # The model's calls and their results, over every run of the loop for this question.
    ran: list[BaseMessage] = field(default_factory=lambda: list[BaseMessage]())

    @property
    def attached(self) -> list[str]:
        return to_read(self.question, self.steering)

    def end(self, answer: Answer) -> Json:
        return finish(answer, self.message, self.tools, self.blocked, self.steps)


@dataclass
class Ran:
    """One run of the model's loop: all its messages, the draft and what its tools made."""

    messages: list[BaseMessage]
    draft: object
    artifacts: list[Json]
