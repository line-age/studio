"""What stands under an answer once, and how short the answer is beside it."""

import json
from typing import Any, cast

import pytest
from langchain_core.messages import AIMessage

from evals.ask import run_case
from evals.cases import load_core
from evals.world import FakeStore, load_world
from src.answer.length import repeats_a_drawing, sentences
from src.middleware.limits import NO_TOOLS, answer_after_a_drawing
from tests.support import bound_tools, scripted

WORLD = load_world("small")
CODES = WORLD["codes"]
CASES = {c.id: c for c in load_core()}
LONG = "Example Pipe Line Co. owns it. It has 3 sections. No source gives an operator."
SHORT = "Example Pipe Line Co. owns it."


def say(text: str, card: bool = False) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": [], "card": card}]}


def answered(case_id: str, *steps):
    outputs = run_case(CASES[case_id], model=scripted(*steps))
    assert outputs["answer"], outputs
    statements = outputs["answer"]["statements"]
    said = [s["text"] for s in statements if s["kind"] == "answer"]
    shapes = [b["kind"] for s in statements if s.get("widget") for b in s["widget"]["blocks"]]
    return said, shapes, outputs


@pytest.mark.parametrize(
    ("text", "count"),
    [
        (SHORT, 1),
        ("It is owned by Example Pipe Line Co. It has 3 sections.", 2),
        ("It rests on Example Gazette, vol. 32 no. 3, p. 41.", 1),
        ("The answer is no. It is not.", 2),
        ("About 76.5 km as drawn", 1),
        ("", 0),
    ],
)
def test_sentences_are_counted_as_a_person_counts_them(text, count):
    assert sentences(text) == count


def test_a_list_or_three_sentences_repeat_a_drawing():
    assert repeats_a_drawing(LONG) and repeats_a_drawing("Known:\n- Owner: Example Gas Co.")
    assert not repeats_a_drawing(SHORT)


def test_a_long_answer_beside_a_table_is_shortened_once_and_keeps_its_table():
    said, shapes, outputs = answered("C2-017", say(LONG, card=True), say(SHORT))
    assert said == [SHORT] and shapes == ["table"]
    assert outputs["model_calls"] == 2 and not outputs["blocked"]


def test_an_answer_still_long_the_second_time_is_shown():
    longer = LONG + " No source gives a name."
    said, _, outputs = answered("C2-017", say(LONG, card=True), say(longer, card=True))
    assert len(said) == 1 and outputs["model_calls"] == 2


def test_the_long_answer_stands_when_the_shorter_one_is_untrue():
    untrue = say("Invented Natural Gas Corp. built it in 1911.", card=True)
    said, shapes, _ = answered("C2-017", say(LONG, card=True), untrue)
    assert said == [LONG] and shapes == ["table"]


def test_the_long_answer_stands_when_the_second_try_fails():
    said, shapes, _ = answered("C2-017", say(LONG, card=True))
    assert said == [LONG] and shapes == ["table"]


def test_a_long_answer_with_nothing_drawn_is_not_sent_back():
    said, shapes, outputs = answered("C1-002", say(SHORT + " It is 20 in. No operator is known."))
    assert len(said) == 1 and shapes == [] and outputs["model_calls"] == 1


def test_a_counted_set_cannot_be_drawn():
    tools = {t.name: t for t in bound_tools(FakeStore(WORLD).client(), network="gas")}
    counted = tools["find_sections"].func
    content, _ = counted(lacking="owner", count_only=True)
    assert "data" not in json.loads(content)
    content, _ = counted(lacking="owner")
    assert json.loads(content)["data"]


def test_a_table_that_lists_the_attached_section_takes_the_place_of_its_card():
    _, shapes, _ = answered(
        "C3-021",
        [("line_sections", {"line_id": CODES["l01"]})],
        [("show", {"set_handle": "D2", "show_as": ["table"]})],
        say(SHORT, card=True),
    )
    assert shapes == ["table"]


def test_a_timeline_the_model_drew_too_is_shown_once():
    _, shapes, _ = answered(
        "C4-055",
        [("show", {"set_handle": "D1", "show_as": ["timeline"], "group_by": "owner"})],
        say(SHORT),
    )
    assert shapes == ["timeline"]


@pytest.mark.parametrize(
    ("artifact", "settings"),
    [({"widgets": {"W1": {}}}, {"tool_choice": NO_TOOLS}), ({"features": []}, {})],
)
def test_what_waits_drawn_is_followed_by_the_answer(artifact, settings):
    from langchain.agents.middleware import ModelRequest, ModelResponse
    from langchain_core.messages import ToolMessage

    call = {"name": "waiting_claims", "args": {}, "id": "1"}
    messages = [
        AIMessage(content="", tool_calls=[call]),
        ToolMessage("{}", tool_call_id="1", name="waiting_claims", artifact=artifact),
    ]
    request = ModelRequest(
        model=scripted(), messages=messages, state=cast("Any", {"messages": messages})
    )
    seen: list[dict] = []

    def answer(request: ModelRequest) -> ModelResponse:
        seen.append(request.model_settings)
        return ModelResponse(result=[AIMessage("")])

    answer_after_a_drawing.wrap_model_call(request, answer)
    assert seen == [settings]
