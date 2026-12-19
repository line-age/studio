"""The reply to a question as the graph writes it into the thread, and the steps Studio
shows while it is worked on."""

import threading
from collections.abc import Callable
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage

from src.agent.question import last_message, question_of
from src.agent.state import AgentState
from src.answer.render import as_text, feature_name
from src.answer.schemas import Answer, Statement
from src.answer.widgets import ToolKey
from src.clients.store_client import objects_in
from src.json_types import Json

STORE_FAILURES = {"unreachable": "store_unreachable", "refused": "store_refused"}

CARD_GONE = "That card is no longer in this chat. Ask again."


def _many(n: int, word: str) -> str:
    return f"{n} {word}" + ("" if n == 1 else "s")


def read_words(sections: int, pipelines: int, others: int = 0) -> str:
    """ "Read 3 sections and 1 pipeline", never "Read 0 sections"."""
    parts = [
        _many(n, w)
        for n, w in ((sections, "section"), (pipelines, "pipeline"), (others, "feature"))
        if n
    ]
    return "Read " + " and ".join(parts) if parts else "Read nothing attached"


# A step only the working line shows while it runs: a tool, or reading what it gave. They
# leave the steps when the loop ends, but for a plan's; what was read is said by
# `Steps.reads`.
LIVE_PHASES = {"tool", "reading"}


def _no_writer(_: Json) -> None:
    return None


class Steps:
    """What the Agent does for a question, in plain words, kept in the graph's state and
    on the reply: Studio shows them as a chain of thought. Says what was read, never what
    is true. With a writer (the graph's stream), every change is sent as it happens, so
    Studio's working line follows a tool while the loop runs (Figma `127:244`)."""

    def __init__(self, writer: Callable[[Json], None] = _no_writer) -> None:
        self.items: list[Json] = []
        self._writer = writer
        self._lock = threading.Lock()

    def _sent(self) -> None:
        self._writer({"steps": [dict(item) for item in self.items]})

    def start(self, text: str, phase: str | None = None) -> None:
        """A step under way; it is done when the next one starts. "thinking" is a step
        before any tool is chosen."""
        self.finish_all()
        self.items.append({"text": text, "done": False, **({"phase": phase} if phase else {})})
        self._sent()

    def add_done(self, text: str) -> None:
        self.items.append({"text": text, "done": True})

    def finish_all(self) -> list[Json]:
        for item in self.items:
            item["done"] = True
        return self.items

    def planned(self, calls: list[tuple[str, ToolKey]]) -> None:
        """More than one tool asked for at once: the plan, each step waiting."""
        with self._lock:
            self.finish_all()
            for call_id, tool in calls:
                self.items.append(
                    {
                        "text": tool,
                        "done": False,
                        "phase": "tool",
                        "tool": tool,
                        "plan": True,
                        "id": call_id,
                        "waiting": True,
                    }
                )
            self._sent()

    def tool_started(self, call_id: str, tool: ToolKey) -> None:
        """A tool runs: its planned step, or a step of its own."""
        with self._lock:
            mine = self._of(call_id)
            if mine is not None:
                mine.pop("waiting", None)
            else:
                self.finish_all()
                self.items.append(
                    {"text": tool, "done": False, "phase": "tool", "tool": tool, "id": call_id}
                )
            self._sent()

    def tool_ended(self, call_id: str, failed: bool = False, nothing: bool = False) -> None:
        with self._lock:
            mine = self._of(call_id)
            if mine is not None:
                mine["done"] = True
                if failed:
                    mine["failed"] = True
                if nothing:
                    mine["nothing"] = True
            self._sent()

    def reading(self) -> None:
        """The tools are back and the model reads what they gave."""
        with self._lock:
            if any(not item["done"] for item in self.items if item.get("phase") == "tool"):
                return
            self.finish_all()
            self.items.append({"text": "Reading the result", "done": False, "phase": "reading"})
            self._sent()

    def drop_live(self) -> None:
        """The loop is over: the tools' own steps go, what was read stays. A plan stays,
        so the answer keeps it folded as "n steps, done" (Figma `127:667`); a planned
        step that never ran keeps `waiting`."""
        self.items = [
            item for item in self.items if item.get("phase") not in LIVE_PHASES or item.get("plan")
        ]

    def _of(self, call_id: str) -> Json | None:
        return next((item for item in self.items if item.get("id") == call_id), None)

    def reads(self, artifacts: list[Json], attached: set[str]) -> None:
        """One step per thing read, or one for all of them when there are many."""
        features = [
            a["features"][0] for a in artifacts if a.get("features") and "context_of" not in a
        ]
        contexts = [a for a in artifacts if "context_of" in a]
        if len(features) > 4:
            sections = sum(1 for f in features if f.get("kind") == "section")
            lines = sum(1 for f in features if f.get("kind") == "line")
            self.add_done(read_words(sections, lines, len(features) - sections - lines))
        else:
            for f in features:
                pipeline = f.get("kind") == "line" and f["id"] not in attached
                name = feature_name(f)
                self.add_done(f"Read its pipeline, {name}" if pipeline else f"Read {name}")
        for a in contexts:
            self.add_done(f"Read what surrounds {feature_name(a['features'][0])}")
        for a in artifacts:
            if "nearby_of" in a:
                me = feature_name(a["context_features"][0])
                self.add_done(f"Looked for the sections nearest {me}")
            if "network_pipelines" in a:
                self.add_done(
                    f"Looked through the network's {_many(a['network_pipelines'], 'pipeline')}"
                )
            if "network" in a:
                self.add_done(f"Looked through the network's {_many(a['network'], 'section')}")
            if "sections_of" in a:
                self.add_done(f"Read its {_many(len(a['members']), 'section')}")
            if "together" in a:
                self.add_done(f"Took the {len(a['together'])} sections together")


def finish(
    answer: Answer,
    question: HumanMessage | None,
    tools: list[str],
    seen: int,
    blocked: list[list[str]] | None = None,
    steps: Steps | None = None,
) -> Json:
    """The end of a turn: the checked answer, on its own message and in the state. A
    change to the view is stamped with the network the question was asked on."""
    answer.checked = True
    on = _network_of(question)
    for statement in answer.statements:
        if statement.view is not None and statement.view.network is None:
            statement.view.network = on
    if steps is not None:
        steps.drop_live()
    return {
        "blocked": blocked or [],
        # The answer travels on its message too, so a reloaded thread shows every turn.
        "messages": [
            AIMessage(
                # One id from the start, so what streams and what is saved are one message.
                id=f"answer-{question.id}" if question is not None and question.id else None,
                content=as_text(answer),
                additional_kwargs={
                    "answer": answer.model_dump(),
                    "answers": question.id if question is not None else None,
                    "tools": tools,
                    "steps": steps.finish_all() if steps is not None else [],
                },
            )
        ],
        "answer": answer.model_dump(),
        "answers": question.id if question is not None else None,
        "tools": tools,
        "steps": steps.finish_all() if steps is not None else [],
        "seen": seen + 1,
    }


def replace_reply(state: AgentState, statements: list[Statement], **more: Any) -> Json:
    """The question's answer, with these statements, replacing the reply it already
    has (one message per question, by id)."""
    question = last_message(state)
    answer_ = Answer(checked=True, statements=statements)
    steps = [{**item, "done": True} for item in objects_in(state, "steps")]
    return {
        "messages": [
            AIMessage(
                id=f"answer-{question.id}" if question is not None and question.id else None,
                content=as_text(answer_),
                additional_kwargs={
                    "answer": answer_.model_dump(),
                    "answers": question.id if question is not None else None,
                    "tools": state.get("tools") or [],
                    "steps": steps,
                },
            )
        ],
        "answer": answer_.model_dump(),
        "answers": question.id if question is not None else None,
        "steps": steps,
        **more,
    }


def _network_of(message: HumanMessage | None) -> str | None:
    """The network key a question was asked on; None for a message that is not one."""
    if message is None:
        return None
    try:
        return question_of(message).network
    except ValueError:
        return None
