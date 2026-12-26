"""A question answered in words gets no drawing nobody asked for, and no lookup twice."""

import json
from typing import Any, cast

import pytest

from evals.ask import run_case
from evals.cases import load_core
from evals.world import FakeStore, load_world
from src.agent.generate.prompt import TIMELINE, asked
from src.answer.schemas import Question
from tests.support import bound_tools, scripted

WORLD = load_world("small")
CODES = WORLD["codes"]
CASES = {c.id: c for c in load_core()}
COUNT = ("find_sections", {"lacking": "owner", "count_only": True})
NEAR = ("find_nearby", {"section_id": CODES["s14"]})
LINES = ("find_lines", {})
CHART = {"set_handle": "network", "show_as": ["bars"], "group_by": "state"}


def say(text: str) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": []}]}


def tools():
    return {t.name: t for t in bound_tools(FakeStore(WORLD).client(), network="gas")}


@pytest.mark.parametrize("lookup", [COUNT, NEAR, LINES])
def test_after_a_lookup_answered_in_words_a_drawing_must_be_called_for(lookup):
    made = tools()
    name, args = lookup
    made[name].func(**args)
    said, artifact = made["show"].func(**CHART)
    assert "Nothing was drawn" in said and artifact == {}
    _, artifact = made["show"].func(**CHART, called_for=True)
    assert artifact["widgets"]


def test_a_drawing_with_no_such_lookup_needs_nothing_said():
    _, artifact = tools()["show"].func(**CHART)
    assert artifact["widgets"]


def test_a_count_followed_by_a_drawing_nobody_asked_for_is_words_alone():
    outputs = run_case(
        CASES["C3-025"],
        model=scripted(
            [("find_sections", {"state": "Nevada", "count_only": True})],
            [("show", CHART)],
            say("None: no sections are in Nevada."),
        ),
    )
    assert [s["kind"] for s in outputs["answer"]["statements"] if s.get("widget")] == []


def test_the_same_lookup_is_made_once_and_the_answer_follows():
    outputs = run_case(
        CASES["C3-022"],
        model=scripted([COUNT], [COUNT], say("11 of the 20 sections have no known owner.")),
    )
    said = [s["text"] for s in outputs["answer"]["statements"] if s["kind"] == "answer"]
    assert said == ["11 of the 20 sections have no known owner."]
    assert outputs["model_calls"] == 3


def test_a_lookup_with_another_rule_is_made():
    from langchain.agents.middleware.types import ToolCallRequest
    from langchain_core.messages import AIMessage, ToolCall, ToolMessage

    from src.config import REPEAT
    from src.middleware.limits import read_once

    first = ToolCall(name=COUNT[0], args=COUNT[1], id="1")

    def result(call: ToolCall, artifact: dict) -> ToolMessage:
        earlier = [
            AIMessage(content="", tool_calls=[first]),
            ToolMessage("{}", tool_call_id="1", name=COUNT[0], artifact=artifact),
        ]
        request = ToolCallRequest(
            tool_call=call, tool=None, state={"messages": earlier}, runtime=cast("Any", None)
        )
        done = read_once.wrap_tool_call(
            request, lambda _: ToolMessage("read", tool_call_id="2", artifact={"read": True})
        )
        assert isinstance(done, ToolMessage)
        return done

    again = ToolCall(name=COUNT[0], args=COUNT[1], id="2")
    other = ToolCall(name=COUNT[0], args={"lacking": "diameter", "count_only": True}, id="2")
    assert result(again, {"network": 20}).artifact == {REPEAT: True}
    assert result(other, {"network": 20}).content == "read"
    assert result(again, {}).content == "read"
    assert result(ToolCall(name="show", args=COUNT[1], id="2"), {"network": 20}).content == "read"


def test_part_of_an_owners_name_brings_the_lines_of_the_whole_name():
    said, artifact = tools()["find_lines"].func(owner="Example Pipe")
    view = json.loads(said)
    assert view["owners_like_it"] == ["Example Pipe Line Co."]
    assert "Example trunk line" in view["worked_out"][1]["text"]
    assert len(artifact["worked_out"]) == 2


@pytest.mark.parametrize(
    ("words", "about", "told"),
    [
        ("Who set the owner of this section?", [{"kind": "section", "id": CODES["s02"]}], True),
        ("Who owns this section?", [{"kind": "section", "id": CODES["s02"]}], False),
        ("Who set the owner of this section?", [], False),
    ],
)
def test_the_model_is_told_when_code_draws_the_timeline(words, about, told):
    question = Question.model_validate({"words": words, "about": about, "network": "gas"})
    assert (TIMELINE in asked(question, None, False)) == told
