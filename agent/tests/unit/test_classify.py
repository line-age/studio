"""A message that is surely not about our app gets its fixed line without waiting for the
answering model; every other goes on. Offline: invented world, scripted model and verdicts."""

import threading
import time

import anthropic
import httpx2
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


def ask(world, model, says, *asked, view=None):
    """Each (words, attached ids) as one turn of a thread; the last turn's output."""
    graph = build_graph(
        store=FakeStore(world).client(), model=model, cite=None, writer=None, classifier=says
    )
    graph.checkpointer = InMemorySaver()
    out = {}
    for n, (words, ids) in enumerate(asked, 1):
        question = {"words": words, "about": [{"kind": "section", "id": i} for i in ids]}
        if view is not None:
            question["view"] = view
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


def test_it_is_told_what_the_answering_model_is_told_about_the_question(world):
    s01 = world["codes"]["s01"]
    says = Says(GO_ON)
    looking = {"selected": 3, "selected_by": "no owner", "filters": ["Owner is Alder Gas"]}
    ask(
        world,
        scripted(GREETING, GREETING),
        says,
        ("Hi there, all", [s01]),
        ("And its owner?", []),
        view=looking,
    )
    first, second = says.asked
    assert (first.words, first.network, first.attached) == ("Hi there, all", "gas", ["section"])
    assert first.recent == []
    assert "3 sections are selected." in first.screen
    assert "no owner" not in first.screen and "Alder" not in first.screen
    assert (second.words, second.attached) == ("And its owner?", ["section"])
    assert second.recent == ["Person (attached: 1): Hi there, all"]
    assert not first.steers_a_search and not second.steers_a_search


def test_button_presses_are_left_out_and_do_not_push_out_what_was_typed(world):
    says = Says(GO_ON)
    graph = build_graph(
        store=FakeStore(world).client(),
        model=scripted(GREETING, GREETING),
        cite=None,
        writer=None,
        classifier=says,
    )
    graph.checkpointer = InMemorySaver()
    pressed = {"kind": "way", "offer": "gone"}
    for n, (words, more) in enumerate(
        [
            ("When was it built?", {}),
            *[("Add to Invented North line", {"action": pressed})] * 5,
            ("The second one", {}),
        ]
    ):
        message = studio_message(words, {"words": words, **more}, id=f"q{n}")
        graph.invoke({"messages": [message]}, {"configurable": {"thread_id": "t"}})
    assert says.asked[-1].recent == ["Person: When was it built?"]


def test_a_plan_the_answering_model_made_is_not_shown_on_the_refusal(world):
    s01 = world["codes"]["s01"]
    plan = [("find_nearby", {"section_id": s01}), ("find_nearby", {"section_id": s01})]
    out = ask(world, scripted(plan, GREETING), Says(SURE_NO, after=0.3), (POEM, [s01]))
    assert said(out) == ("refusal", FIXED_LINES["unrelated"])
    assert out["messages"][-1].additional_kwargs["steps"] == []


def test_an_earlier_question_asked_again_is_not_asked_about_twice(world):
    says = Says(GO_ON)
    again = {"statements": [{"kind": "asked_again", "text": "", "refs": [], "value": "Q1"}]}
    out = ask(
        world,
        scripted(GREETING, again, GREETING),
        says,
        ("Hi there, all", []),
        ("Ask my first question again.", []),
    )
    assert [s["kind"] for s in out["answer"]["statements"]] == ["asked_again", "greeting"]
    assert [m.words for m in says.asked] == ["Hi there, all", "Ask my first question again."]


def test_it_is_not_asked_again_when_the_answering_model_is_tried_again(world):
    class Busy(ScriptedModel):
        _failed: bool = PrivateAttr(default=False)

        def _generate(self, *args, **kwargs):
            if not self._failed:
                self._failed = True
                request = httpx2.Request("POST", "https://model.invalid/v1/messages")
                raise anthropic.APIConnectionError(request=request)
            return super()._generate(*args, **kwargs)

    says = Says(GO_ON)
    out = ask(world, Busy(messages=scripted(GREETING).messages), says, ("Hi there, all", []))
    assert said(out)[0] == "greeting"
    assert len(says.asked) == 1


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
