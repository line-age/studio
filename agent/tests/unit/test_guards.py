"""Guards on what comes in and what goes out: a message code cannot answer is turned away
before anything is read, and an answer cut off by the output limit is said as such.
Offline: invented world, scripted model."""

import json

import pytest
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from pydantic import Field

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.render import FIXED_LINES
from tests.support import ScriptedModel, scripted, studio_message
from tests.unit.test_graph import unknown_owner


@pytest.fixture
def world():
    return load_world("small")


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
