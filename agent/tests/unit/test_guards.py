"""Guards on what comes in and what goes out: a message code cannot answer is turned away
before anything is read, and an answer cut off by the output limit is said as such.
Offline: invented world, scripted model."""

import json
import re
import uuid
from typing import cast

import pytest
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver
from pydantic import Field

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.agent.question import earlier_questions
from src.agent.state import AgentState
from src.answer.render import FIXED_LINES
from src.config import MAX_ATTACHED, MAX_QUESTION_CHARS, ROOT
from tests.support import ScriptedModel, scripted, studio_message
from tests.unit.test_graph import unknown_owner


@pytest.fixture
def world():
    return load_world("small")


def turn(world, words, network="gas", raw=None):
    """One typed message about a section: what came of it, and what store was asked."""
    store = FakeStore(world)
    graph = build_graph(store=store.client(), model=scripted(), cite=None, writer=None)
    about = [{"kind": "section", "id": world["codes"]["s01"]}]
    question = raw or {"words": words, "about": about, "network": network}
    out = graph.invoke({"messages": [studio_message(words, question, id="q1")]})
    [statement] = out["answer"]["statements"]
    return statement, out, store.requests


@pytest.mark.parametrize(
    ("words", "line"),
    [
        ("", "blank"),
        (" \n\t ", "blank"),
        ("a" * (MAX_QUESTION_CHARS + 1), "too_long"),
        ("Clear the filters " + "please " * MAX_QUESTION_CHARS, "too_long"),
    ],
)
def test_a_message_code_cannot_take_is_refused_and_nothing_is_read(world, words, line):
    statement, out, requests = turn(world, words)
    assert (statement["kind"], statement["text"]) == ("refusal", FIXED_LINES[line])
    assert requests == [] and out["steps"] == [] and out["answers"] == "q1"


def test_a_message_of_exactly_the_most_characters_is_answered(world):
    words = "Clear the filters".ljust(MAX_QUESTION_CHARS)
    statement, _, _ = turn(world, words)
    assert statement["kind"] == "view_change"


def test_a_message_that_is_not_one_studio_sends_says_to_reload(world):
    statement, out, requests = turn(world, "Hi", raw={"words": "Hi", "nonsense": 1})
    assert (statement["kind"], statement["text"]) == ("refusal", FIXED_LINES["not_a_question"])
    assert requests == [] and out["answers"] == "q1"


def test_the_line_for_a_long_message_names_the_limit_in_force():
    assert f"{MAX_QUESTION_CHARS:,} characters" in FIXED_LINES["too_long"]


@pytest.mark.parametrize(
    ("words", "network"),
    [("", "gas"), ("a" * (MAX_QUESTION_CHARS + 1), "gas"), ("Who owns it?", None)],
)
def test_a_message_turned_away_is_flagged_and_cannot_be_asked_again(world, words, network):
    _, out, _ = turn(world, words, network)
    assert {"kind": "blocked", "code": "question_refused", "attempt": 1} in out["flags"]
    later = studio_message("Ask that again", {"words": "Ask that again"}, id="q2")
    assert earlier_questions([*out["messages"], later], later) == []


@pytest.mark.parametrize("words", ["", "a" * (MAX_QUESTION_CHARS + 1)])
def test_a_button_is_never_held_to_the_rules_for_typed_words(world, words):
    graph = build_graph(store=FakeStore(world).client(), model=scripted(), cite=None, writer=None)
    pressed = {"words": words, "action": {"kind": "fresh_start"}}
    out = graph.invoke({"messages": [studio_message(words, pressed, id="q1")]})
    assert out["messages"] == [] and out["answer"] is None


def test_a_follow_up_to_too_many_things_does_not_read_them_after_all(world):
    store = FakeStore(world)
    model = scripted({"statements": [{"kind": "greeting", "text": "", "refs": []}]})
    graph = build_graph(store=store.client(), model=model, cite=None, writer=None)
    graph.checkpointer = InMemorySaver()
    config: RunnableConfig = {"configurable": {"thread_id": "t"}}
    about = [{"kind": "section", "id": str(uuid.uuid4())} for _ in range(MAX_ATTACHED + 1)]
    many = {"words": "Who owns these?", "about": about}
    out = graph.invoke({"messages": [studio_message("a", many, id="q1")]}, config)
    assert out["answer"]["statements"][0]["text"] == FIXED_LINES["too_many_attached"]
    graph.invoke({"messages": [studio_message("b", {"words": "Hello"}, id="q2")]}, config)
    assert store.requests == []


@pytest.mark.parametrize("answer", ["x", {"statements": "x"}, {"statements": [{"view": "x"}]}])
def test_a_reply_that_is_not_one_of_ours_does_not_stop_a_card_being_recorded(world, answer):
    graph = build_graph(store=FakeStore(world).client(), model=scripted(), cite=None, writer=None)
    odd = AIMessage("", id="a", additional_kwargs={"answer": answer})
    pressed = {"words": "", "action": {"kind": "outcome", "offer": "gone", "state": "done"}}
    out = graph.invoke({"messages": [odd, studio_message("", pressed, id="q1")]})
    assert out["answers"] == "q1"


STUDIO_STOP = ROOT.parent / "frontend" / "src" / "data" / "agent" / "use-agent.ts"


@pytest.mark.parametrize("stopped_before", ["guardrails", "generate_reply"])
def test_studios_stop_leaves_the_thread_with_nothing_to_run(world, stopped_before):
    """Studio ends a stopped run as one of the graph's nodes, by name."""
    [as_node] = re.findall(r'asNode: "(\w+)"', STUDIO_STOP.read_text())
    graph = build_graph(store=FakeStore(world).client(), model=scripted(), cite=None, writer=None)
    graph.checkpointer = InMemorySaver()
    config: RunnableConfig = {"configurable": {"thread_id": "t"}}
    asked = {"messages": [studio_message("Hello", {"words": "Hello"}, id="q1")]}
    graph.invoke(cast(AgentState, asked), config, interrupt_before=[stopped_before])
    assert graph.get_state(config).next == (stopped_before,)
    graph.update_state(config, {"cite_job": None}, as_node=as_node)
    assert graph.get_state(config).next == ()


class Watching(ScriptedModel):
    """Keeps every message the model was shown."""

    shown: list[str] = Field(default_factory=list)

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.shown.append("\n".join(str(m.content) for m in messages))
        return super()._generate(messages, stop=stop, run_manager=run_manager, **kwargs)


# An answer cut off by the output limit


class CutOff(ScriptedModel):
    """Answers with a draft cut off half way, as the API does at max_tokens."""

    calls: int = 0

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.calls += 1
        message = AIMessage(
            content='{"statements": [{"kind": "unknown", "text": "No source says',
            response_metadata={"stop_reason": "max_tokens"},
        )
        return ChatResult(generations=[ChatGeneration(message=message)])


def test_an_answer_cut_off_by_the_output_limit_is_said_and_not_tried_again(world):
    s01 = world["codes"]["s01"]
    model = CutOff(messages=iter([]))
    graph = build_graph(store=FakeStore(world).client(), model=model, cite=None, writer=None)
    question = {"words": "Who owns this section?", "about": [{"kind": "section", "id": s01}]}
    out = graph.invoke({"messages": [studio_message(question["words"], question, id="q1")]})
    assert [s["text"] for s in out["answer"]["statements"]] == [FIXED_LINES["check_failed"]]
    assert any("cut off at the output limit" in line for b in out["blocked"] for line in b)
    assert model.calls == 1


class EmptyThenAnswers(ScriptedModel):
    calls: int = 0

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.calls += 1
        if self.calls > 1:
            return super()._generate(messages, stop=stop, run_manager=run_manager, **kwargs)
        message = AIMessage(content="", response_metadata={"stop_reason": "max_tokens"})
        return ChatResult(generations=[ChatGeneration(message=message)])


def test_a_reply_that_used_its_whole_limit_and_said_nothing_is_tried_once_more(world):
    s01 = world["codes"]["s01"]
    model = EmptyThenAnswers(messages=iter(scripted(unknown_owner(s01)).messages))
    out, _ = ask_about(world, model, [s01], words="Who owns this section?")
    assert [s["kind"] for s in out["answer"]["statements"]] == ["unknown"]
    assert model.calls == 2


# A cap on what is read


def ask_about(world, model, codes, words="Who owns these?"):
    store = FakeStore(world)
    graph = build_graph(store=store.client(), model=model, cite=None, writer=None)
    question = {"words": words, "about": [{"kind": "section", "id": c} for c in codes]}
    out = graph.invoke({"messages": [studio_message(words, question, id="q1")]})
    return out, store


def test_more_than_two_hundred_attached_is_a_fixed_line_with_nothing_read(world):
    from src.config import MAX_ATTACHED

    class Never(ScriptedModel):
        def _generate(self, *args, **kwargs):
            raise AssertionError("the model was asked")

    codes = [f"00000000-0000-4000-8000-{n:012d}" for n in range(MAX_ATTACHED + 1)]
    out, store = ask_about(world, Never(messages=iter([])), codes)
    assert [s["text"] for s in out["answer"]["statements"]] == [FIXED_LINES["too_many_attached"]]
    assert store.requests == []
    assert str(MAX_ATTACHED) in FIXED_LINES["too_many_attached"]


def test_a_change_on_too_many_sections_keeps_its_own_line(world):
    from src.config import MAX_ATTACHED
    from src.flows import change_flow

    codes = [f"00000000-0000-4000-8000-{n:012d}" for n in range(MAX_ATTACHED + 1)]
    out, _ = ask_about(world, scripted(), codes, words="Make these a pipeline")
    assert [s["text"] for s in out["answer"]["statements"]] == [change_flow.LINES["too_many"]]


def test_past_the_first_features_the_model_sees_claims_without_their_citations(world):
    from src.config import FULL_VIEWS

    sections = [fid for code, fid in sorted(world["codes"].items()) if code.startswith("s")]
    assert len(sections) > FULL_VIEWS + 1
    model = Watching(messages=iter(scripted(unknown_owner(sections[0])).messages))
    ask_about(world, model, sections)
    shown = model.shown[0]
    views = [json.loads(line) for line in shown.split("\n") if line.startswith('{"id"')]
    full, brief = views[:FULL_VIEWS], views[FULL_VIEWS:]
    assert brief and all("citations_left_out" in v for v in brief)
    assert all("citations" not in c for v in brief for c in v["claims"])
    assert any(c["citations"] for v in full for c in v["claims"])
    assert all("citations_left_out" not in v for v in full)


def test_a_claim_shown_without_its_citations_is_still_stated_with_its_source(world):
    from src.config import FULL_VIEWS

    sections = [fid for code, fid in sorted(world["codes"].items()) if code.startswith("s")]
    late = next(
        (fid, c)
        for fid in sections[FULL_VIEWS:]
        for c in world["features"][fid]["claims"]
        if c["status"] == "accepted" and c.get("value_text") and c.get("citations")
    )
    fid, claim = late

    class StatesIt(ScriptedModel):
        def _generate(self, messages, stop=None, run_manager=None, **kwargs):
            handle = next(
                c["id"]
                for m in messages
                if m.type == "tool" and m.name == "read_feature"
                for v in [json.loads(str(m.content))]
                if v["id"] == fid
                for c in v["claims"]
                if c.get("value_text") == claim["value_text"]
            )
            draft = {
                "statements": [
                    {
                        "kind": "fact",
                        "text": "It is {c1.value}.",
                        "refs": [{"key": "c1", "type": "claim", "id": handle}],
                        "attribute": None,
                    }
                ]
            }
            return ChatResult(
                generations=[ChatGeneration(message=AIMessage(content=json.dumps(draft)))]
            )

    out, _ = ask_about(world, StatesIt(messages=iter([])), sections)
    [statement] = out["answer"]["statements"]
    assert statement["kind"] == "fact", out["blocked"]
    ref = statement["refs"][0]
    assert ref["id"] == claim["id"] and ref.get("source")
