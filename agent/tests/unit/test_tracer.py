"""Who traced a section (R14): shown to the person, written by code, never sent to the
model. On the small world every route is asserted by its tracer, "Jordan Sample"."""

import copy

import pytest
from langchain_core.messages import HumanMessage
from langgraph.checkpoint.memory import InMemorySaver
from pydantic import PrivateAttr

from evals.fake_store import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.render import Read, Unfillable, as_text, render_statement
from src.answer.schemas import Answer, DraftStatement, Statement
from src.answer.tracer import name_tracers
from src.clients.store_client import StoreError
from tests.support import ScriptedModel, scripted

NAME = "Jordan Sample"


class Recording(ScriptedModel):
    """A scripted model that keeps every message it was sent."""

    _sent: list[str] = PrivateAttr(default_factory=list)

    @property
    def sent(self) -> list[str]:
        return self._sent

    def _generate(self, messages, *args, **kwargs):
        self._sent.append(" ".join(str(m.content) for m in messages))
        return super()._generate(messages, *args, **kwargs)


def recording(*steps) -> Recording:
    return Recording(messages=scripted(*steps).messages)


def traced(feature_id):
    return {
        "statements": [
            {
                "kind": "traced",
                "text": "",
                "refs": [{"key": "s", "type": "feature", "id": feature_id}],
            }
        ]
    }


def unknown_owner(feature_id):
    return {
        "statements": [
            {
                "kind": "unknown",
                "text": "",
                "refs": [{"key": "f1", "type": "feature", "id": feature_id}],
                "attribute": "owner",
            }
        ]
    }


@pytest.fixture
def world():
    return load_world("small")


def chat(world, model):
    graph = build_graph(store=FakeStore(world).client(), model=model)
    graph.checkpointer = InMemorySaver()
    config = {"configurable": {"thread_id": "t"}}

    def ask(words, about, n):
        question = {"words": words, "about": [{"kind": "section", "id": i} for i in about]}
        message = HumanMessage(words, id=f"q{n}", additional_kwargs={"question": question})
        return graph.invoke({"messages": [message]}, config)

    return ask


def texts(out):
    return [s["text"] for s in out["answer"]["statements"]]


def test_who_traced_a_section_is_said_with_the_tracers_name(world):
    s01 = world["codes"]["s01"]
    out = chat(world, recording(traced(s01)))("Who traced this section?", [s01], 1)
    [line] = texts(out)
    assert line.endswith(f"was traced by {NAME}.")
    assert out["answer"]["statements"][0]["kind"] == "traced"


def test_the_model_never_sees_the_name_not_even_in_the_next_turns_history(world):
    s01 = world["codes"]["s01"]
    model = recording(traced(s01), unknown_owner(s01))
    ask = chat(world, model)
    ask("Who traced this section?", [s01], 1)
    second = ask("And who owns it?", [s01], 2)
    assert len(model.sent) == 2
    assert all(NAME not in sent for sent in model.sent)
    # The history it was given says what was answered, without the name.
    assert "Said who traced section" in model.sent[1]
    assert NAME not in second["messages"][1].content


def test_store_not_saying_who_traced_it_is_said_plainly(world):
    s01 = world["codes"]["s01"]
    world = copy.deepcopy(world)
    for claim in world["features"][s01]["claims"]:
        if claim["attribute_key"] == "route":
            claim["asserted_by_kind"] = "pipeline"
    [line] = texts(chat(world, recording(traced(s01)))("Who traced it?", [s01], 1))
    assert line.startswith("Store does not say who traced ")


def test_only_a_person_who_asserted_an_accepted_route_is_a_tracer(world):
    s01 = world["codes"]["s01"]
    store = FakeStore(world).client()
    assert store.tracers(s01) == [NAME]
    for claim in world["features"][s01]["claims"]:
        if claim["attribute_key"] == "route":
            claim["status"] = "candidate"
    assert FakeStore(world).client().tracers(s01) == []
    # Nothing else the client returns holds the name.
    assert NAME not in str(store.feature(s01))
    with pytest.raises(StoreError):
        store.tracers("not an id")


def test_a_store_that_cannot_be_read_for_the_name_says_so():
    class Gone:
        def tracers(self, feature_id):
            raise StoreError("unreachable")

    statement = Statement(
        kind="traced",
        text="Section 11111111 was traced by {tracer}.",
        refs=[{"type": "feature", "id": "11111111-1111-4111-8111-111111111111"}],
    )
    [said] = name_tracers(Answer(statements=[statement]), Gone()).statements
    assert said.text == "Who traced Section 11111111 could not be read from store just now."


def test_who_traced_names_one_section_read_in_this_run_and_nothing_else(world):
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]
    read = Read()
    read.features = {s01: {"id": s01, "kind": "section"}, "p": {"id": "p", "kind": "line"}}

    def draft(*ids):
        refs = [{"key": f"k{i}", "type": "feature", "id": fid} for i, fid in enumerate(ids)]
        return DraftStatement(kind="traced", text="", refs=refs)

    assert render_statement(draft(s01), read).text.endswith("was traced by {tracer}.")
    for bad in (draft(), draft(s01, "p"), draft("p"), draft(s02)):
        with pytest.raises(Unfillable):
            render_statement(bad, read)


def test_the_copy_of_an_answer_never_holds_the_name():
    statement = Statement(
        kind="traced",
        text=f"Section 11111111 was traced by {NAME}.",
        refs=[{"type": "feature", "id": "1", "label": "section 11111111"}],
    )
    assert as_text(Answer(statements=[statement])) == "Said who traced section 11111111."
