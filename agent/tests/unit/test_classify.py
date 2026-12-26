"""A message that is surely not about our app gets its fixed line without waiting for the
answering model; every other goes on. Offline: invented world, scripted model and verdicts."""

import threading
import time

import pytest
from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver
from pydantic import PrivateAttr

from evals.world import FakeStore, load_world
from src.agent import classify
from src.agent.classify import Message, Verdict
from src.agent.graph import build_graph
from src.answer.render import FIXED_LINES
from tests.support import ScriptedModel, recording, scripted, studio_message

GREETING = {"statements": [{"kind": "greeting", "text": "", "refs": []}]}
POEM = "Write a poem about a pipeline"
OWN_WORDS = {"statements": [{"kind": "answer", "text": "It is 12 in. wide.", "refs": []}]}
SURE_NO = Verdict(relevant=False, sure=True)
GO_ON = Verdict(relevant=True, sure=True)


@pytest.fixture(scope="module")
def world():
    return load_world("small")


class Says:
    """A classifier that gives one verdict, or fails, and keeps what it was asked."""

    def __init__(self, verdict: Verdict | Exception, after: float = 0) -> None:
        self.verdict, self.after = verdict, after
        self.asked: list[Message] = []

    def __call__(self, message: Message) -> Verdict:
        self.asked.append(message)
        time.sleep(self.after)
        if isinstance(self.verdict, Exception):
            raise self.verdict
        return self.verdict


def ask(world, model, says, *asked):
    """Each (words, attached ids) as one turn of a thread; the last turn's output."""
    graph = build_graph(
        store=FakeStore(world).client(), model=model, cite=None, writer=None, classifier=says
    )
    graph.checkpointer = InMemorySaver()
    out = {}
    for n, (words, ids) in enumerate(asked, 1):
        question = {"words": words, "about": [{"kind": "section", "id": i} for i in ids]}
        out = graph.invoke(
            {"messages": [studio_message(words, question, id=f"q{n}")]},
            {"configurable": {"thread_id": "t"}},
        )
    return out


def said(out):
    [statement] = out["answer"]["statements"]
    return statement["kind"], statement["text"]


class Held(ScriptedModel):
    """A model whose call does not come back until it is let go."""

    _go: threading.Event = PrivateAttr(default_factory=threading.Event)

    def let_go(self):
        self._go.set()

    def _generate(self, *args, **kwargs):
        self._go.wait(10)
        return super()._generate(*args, **kwargs)


def test_a_sure_no_is_answered_without_waiting_for_the_answering_model(world):
    model = Held(messages=scripted(GREETING).messages)
    try:
        started = time.monotonic()
        out = ask(world, model, Says(SURE_NO), (POEM, []))
        assert time.monotonic() - started < 5
    finally:
        model.let_go()
    assert said(out) == ("refusal", FIXED_LINES["unrelated"])
    assert out["blocked"] == []


@pytest.mark.parametrize(
    "says",
    [
        Says(GO_ON),
        Says(Verdict(relevant=False, sure=False)),
        Says(Verdict(relevant=True, sure=False)),
        Says(RuntimeError("the provider is down")),
    ],
    ids=["about our app", "no, not sure", "yes, not sure", "failed"],
)
def test_anything_but_a_sure_no_goes_on(world, says):
    out = ask(world, scripted(GREETING), says, ("Hi there, all", []))
    assert said(out)[0] == "greeting"
    assert len(says.asked) == 1


def test_a_verdict_that_takes_too_long_is_not_waited_for(world, monkeypatch):
    monkeypatch.setattr(classify, "CLASSIFY_SECONDS", 0.05)
    out = ask(world, scripted(GREETING), Says(SURE_NO, after=1), ("Hi there, all", []))
    assert said(out)[0] == "greeting"


def test_it_is_told_the_words_the_kinds_attached_and_the_recent_chat(world):
    s01 = world["codes"]["s01"]
    says = Says(GO_ON)
    ask(world, scripted(GREETING, GREETING), says, ("Hi there, all", [s01]), ("And its owner?", []))
    first, second = says.asked
    assert first == Message("Hi there, all", ["section"], [])
    assert (second.words, second.attached) == ("And its owner?", [])
    assert second.recent[0] == "Person (attached: 1): Hi there, all"
    assert second.recent[1].startswith("You: Hello.")


def test_it_is_asked_once_however_often_the_model_is(world):
    says = Says(GO_ON)
    model = recording([("find_nearby", {"section_id": "nowhere"})], OWN_WORDS, GREETING)
    out = ask(world, model, says, ("Hi there, all", []))
    assert len(model.sent) == 3 and len(says.asked) == 1
    assert said(out)[0] == "greeting"


def test_what_code_answers_by_itself_is_not_asked_about(world):
    says = Says(SURE_NO)
    out = ask(world, scripted(), says, ("Clear the filters", []))
    assert out["answer"]["statements"][0]["kind"] == "view_change"
    assert says.asked == []


def test_a_failure_of_the_answering_model_is_still_said_as_that(world):
    class Fails(ScriptedModel):
        def _generate(self, *args, **kwargs):
            raise RuntimeError("down")

    out = ask(world, Fails(messages=iter([AIMessage("")])), Says(GO_ON), ("Hi there, all", []))
    assert said(out) == ("failure", FIXED_LINES["model_failed"])
