"""A lookup answered in words is followed by the answer, lines come as a table from four
on, a long answer is shortened once, and no lookup is made twice."""

import copy
import json
from typing import Any, cast

import pytest
from langchain.agents.middleware import ModelRequest, ModelResponse
from langchain.agents.middleware.types import ToolCallRequest
from langchain_core.messages import AIMessage, ToolCall, ToolMessage

from evals.ask import run_case
from evals.cases import load_core
from evals.world import FakeStore, load_world
from src.agent.generate.prompt import TIMELINE, asked
from src.answer.length import too_long
from src.answer.schemas import Question
from src.config import ANSWER_NEXT, REPEAT
from src.middleware.limits import MADE, NO_TOOLS, answer_after_words, read_once
from src.tools.context import WHOLE
from tests.support import bound_tools, scripted

WORLD = load_world("small")
CODES = WORLD["codes"]
CASES = {c.id: c for c in load_core()}
COUNT = ("find_sections", {"lacking": "owner", "count_only": True})
WORDY = "- Different: " + "word " * 19 + "\n- Same: both first shown on the 1932 map"
SHORT = "- Same: both first shown on the 1932 map"


def say(text: str) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": []}]}


def tools(world: dict = WORLD) -> dict:
    return {t.name: t for t in bound_tools(FakeStore(world).client(), network="gas")}


@pytest.mark.parametrize(
    ("tool", "args", "stops"),
    [
        ("find_sections", {"lacking": "owner", "count_only": True}, True),
        ("find_sections", {"lacking": "owner", "count_only": True, "after": "draw"}, False),
        ("find_sections", {"lacking": "owner"}, False),
        ("find_nearby", {"section_id": CODES["s14"]}, True),
        ("find_nearby", {"section_id": CODES["s14"], "after": "read"}, False),
        ("find_lines", {}, True),
        ("find_lines", {"after": "draw"}, True),
        ("find_lines", {"after": "read"}, False),
    ],
)
def test_a_lookup_answered_in_words_says_the_answer_is_next(tool, args, stops):
    _, artifact = tools()[tool].func(**args)
    assert bool(artifact[ANSWER_NEXT]) is stops


def test_a_count_that_will_be_drawn_keeps_its_set():
    counted = tools()["find_sections"].func
    assert "data" not in json.loads(counted(lacking="owner", count_only=True)[0])
    assert json.loads(counted(lacking="diameter", count_only=True, after="draw")[0])["data"]


WORDS = {ANSWER_NEXT: True}
SCREEN = {"screen": {"kind": "zoom"}}
FILTERS = {"set_filters": [{"filter": "state"}]}
READ = {"features": []}


@pytest.mark.parametrize(
    ("results", "stopped"),
    [
        ([("find_sections", WORDS)], True),
        ([("find_sections", {ANSWER_NEXT: False, "network": 20})], False),
        ([("set_filters", FILTERS), ("find_sections", WORDS)], True),
        ([("move_map", SCREEN), ("find_nearby", WORDS)], True),
        ([("find_sections", WORDS), ("show", {"widgets": {"W1": {}}})], True),
        ([("find_sections", WORDS), ("set_style", {})], False),
        ([("find_sections", WORDS), ("read_feature", READ)], False),
        ([("read_feature", READ)], False),
    ],
)
def test_after_words_the_answer_follows_unless_something_else_was_read(results, stopped):
    calls = [ToolCall(name=name, args={}, id=str(n)) for n, (name, _) in enumerate(results)]
    messages = [
        AIMessage(content="", tool_calls=calls),
        *(
            ToolMessage("{}", tool_call_id=str(n), name=name, artifact=artifact)
            for n, (name, artifact) in enumerate(results)
        ),
    ]
    request = ModelRequest(
        model=scripted(), messages=messages, state=cast("Any", {"messages": messages})
    )
    seen: list[dict] = []

    def answer(request: ModelRequest) -> ModelResponse:
        seen.append(request.model_settings)
        return ModelResponse(result=[AIMessage("")])

    answer_after_words.wrap_model_call(request, answer)
    assert seen == [{"tool_choice": NO_TOOLS} if stopped else {}]


def with_lines(more: int) -> dict:
    world = copy.deepcopy(WORLD)
    line = world["features"][CODES["l01"]]
    link = next(x for x in world["links"] if x["to_feature_id"] == line["id"])
    for n in range(more):
        new = f"00000000-0000-4000-8000-00000000000{n}"
        world["features"][new] = {**copy.deepcopy(line), "id": new, "links": []}
        world["links"].append(
            {**link, "id": f"10000000-0000-4000-8000-00000000000{n}", "to_feature_id": new}
        )
    return world


@pytest.mark.parametrize(
    ("more", "args", "drawn"),
    [(0, {}, False), (2, {}, True), (2, {"count_only": True}, False)],
)
def test_lines_come_as_a_table_from_four_on(more, args, drawn):
    said, artifact = tools(with_lines(more))["find_lines"].func(**args)
    assert ("widgets" in artifact) is drawn and ("display" in json.loads(said)) is drawn
    if drawn:
        [widget] = artifact["widgets"].values()
        [table] = widget["blocks"]
        assert table["kind"] == "table" and len(table["rows"]) == 2 + more


def test_part_of_an_owners_name_brings_the_lines_of_the_whole_name():
    said, artifact = tools()["find_lines"].func(owner="Example Pipe")
    view = json.loads(said)
    assert view["owners_like_it"] == ["Example Pipe Line Co."]
    assert "Example trunk line" in view["worked_out"][1]["text"]
    assert len(artifact["worked_out"]) == 2


def test_a_section_the_model_reads_is_told_of_its_card_and_an_attached_one_is_not():
    made = tools()
    first, _ = made["read_context"].func(section_id=CODES["s14"])
    made["read_context"].context.by_model = True
    second, _ = made["read_context"].func(section_id=CODES["s15"])
    assert "next" not in json.loads(first) and json.loads(second)["next"] == WHOLE


def test_the_section_a_lookup_said_it_reads_next_is_followed_by_the_answer():
    made = tools()
    made["read_context"].context.by_model = True
    _, before = made["read_context"].func(section_id=CODES["s02"])
    made["find_nearby"].func(section_id=CODES["s14"], after="read")
    _, after = made["read_context"].func(section_id=CODES["s15"])
    assert not before[ANSWER_NEXT] and after[ANSWER_NEXT]


def test_a_long_answer_is_told_how_it_is_long():
    seen: list = []
    model = scripted(say(WORDY), say(SHORT))
    made = type(model)._generate

    def generate(self, messages, *args, **kwargs):
        seen.append(messages)
        return made(self, messages, *args, **kwargs)

    type(model)._generate = generate
    try:
        run_case(CASES["C2-014"], model=model)
    finally:
        type(model)._generate = made
    assert "a line of 20 words, over 18" in seen[1][-1].content


def test_a_lead_says_the_fact_it_is_about():
    said, _ = tools()["read_context"].func(section_id=CODES["s14"])
    about = [lead.get("about") for lead in json.loads(said)["leads"]]
    assert "owner" in about and None in about


@pytest.mark.parametrize(
    ("text", "long"),
    [
        ("word " * 80, False),
        ("word " * 81, True),
        ("- " + "word " * 18, False),
        ("- " + "word " * 19, True),
        ("word " * 19, False),
    ],
)
def test_an_answer_is_too_long_past_eighty_words_or_eighteen_in_a_line(text, long):
    assert bool(too_long(text.strip())) is long


def answered(case_id: str, *steps):
    outputs = run_case(CASES[case_id], model=scripted(*steps))
    said = [s["text"] for s in outputs["answer"]["statements"] if s["kind"] == "answer"]
    return said, outputs


def test_a_long_answer_with_nothing_drawn_is_shortened_once():
    said, outputs = answered("C2-014", say(WORDY), say(SHORT))
    assert said == [SHORT] and outputs["model_calls"] == 2 and not outputs["blocked"]


def test_the_long_answer_stands_when_the_shorter_one_is_untrue():
    said, _ = answered("C2-014", say(WORDY), say("Invented Natural Gas Corp. built both in 1911."))
    assert said == [WORDY]


def test_an_answer_within_its_length_is_not_sent_back():
    said, outputs = answered("C2-014", say(SHORT))
    assert said == [SHORT] and outputs["model_calls"] == 1


def test_the_same_lookup_is_made_once_and_the_answer_follows():
    said, outputs = answered(
        "C3-022", [COUNT], [COUNT], say("11 of the 20 sections have no known owner.")
    )
    assert said == ["11 of the 20 sections have no known owner."] and outputs["model_calls"] == 3


def test_a_lookup_with_another_rule_is_made():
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


@pytest.mark.parametrize(
    ("args", "artifact", "told"),
    [
        ({"also_asked": True}, {"set_filters": {"rule": "in Oklahoma"}}, True),
        ({"also_asked": True}, {"screen": {"kind": "clear"}}, True),
        ({}, {"set_filters": {"rule": "in Oklahoma"}}, False),
        ({"also_asked": True}, {}, False),
    ],
)
def test_a_change_made_beside_a_question_says_it_is_made(args, artifact, told):
    request = ToolCallRequest(
        tool_call=ToolCall(name="set_filters", args=args, id="1"),
        tool=None,
        state={"messages": []},
        runtime=cast("Any", None),
    )
    done = read_once.wrap_tool_call(
        request, lambda _: ToolMessage("Set.", tool_call_id="1", artifact=artifact)
    )
    assert isinstance(done, ToolMessage)
    assert done.content == (f"Set. {MADE}" if told else "Set.")
    assert done.artifact == artifact
