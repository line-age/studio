"""The judge reads the path as well as the answer: what was drawn, which tools the model
called itself and with what, and how many times it was called. Each check is shown a wrong
answer that the judge used to pass."""

import dataclasses

import pytest

from evals.ask import run_case
from evals.cases import load
from evals.judge import check, drawn
from evals.world import load_world
from tests.evals.test_scenario_cases import COUNTED, GOOD, _drawn, _own
from tests.support import scripted

WORLD = load_world("small")
CASES = {c.id: c for c in load()}


def ran(case_id: str, *steps, must: dict | None = None, must_not: dict | None = None):
    case = CASES[case_id]
    case = dataclasses.replace(
        case,
        must=case.must if must is None else must,
        must_not=case.must_not if must_not is None else must_not,
    )
    outputs = run_case(CASES[case_id], model=scripted(*(steps or GOOD[case_id])))
    return check(case, WORLD, outputs), outputs


def show(**args) -> list:
    return [("show", {"set_handle": "network", **args})]


BY_STATE_KM = {"shape": "table", "columns": ["State", "Sections", "Km"]}
HOW_KNOWN = {"shape": "donut", "group": "how far the owner is known", "unit": "sections"}


def test_the_widget_a_case_names_passes():
    found, _ = ran("B56-003", must={"widgets": [BY_STATE_KM]})
    assert found["drawn"]["score"]


@pytest.mark.parametrize(
    ("case_id", "wanted", "steps"),
    [
        ("B56-003", BY_STATE_KM, [show(show_as=["bars"], group_by="owner"), _drawn(1)]),
        ("B56-002", HOW_KNOWN, [show(show_as=["bars"], group_by="edition"), _drawn(1)]),
        ("B56-003", BY_STATE_KM, [show(show_as=["table"], group_by="owner"), _drawn(1)]),
    ],
)
def test_another_drawing_than_the_one_asked_for_fails(case_id, wanted, steps):
    found, _ = ran(case_id, *steps, must={"widgets": [wanted]})
    assert not found["drawn"]["score"] and not found["case_passed"]["score"]


def test_a_drawing_nobody_asked_for_fails():
    found, _ = ran(
        "B56-001",
        show(show_as=["bars"], group_by="owner"),
        show(show_as=["table"], group_by="state"),
        {"statements": [*_drawn(1)["statements"], *_drawn(2)["statements"]]},
        must={"widgets": [{"shape": "bars", "group": "owner", "unit": "sections"}]},
    )
    assert "table" in found["drawn"]["comment"]


def test_a_case_that_expects_no_drawing_fails_on_one():
    found, _ = ran("B56-001", must={"widgets": []})
    assert not found["drawn"]["score"]


def test_a_card_is_of_the_thing_the_case_names():
    right, outputs = ran("B58-005", must={"widgets": [{"shape": "facts", "of": "s02"}]})
    assert right["drawn"]["score"], drawn(outputs["answer"], WORLD)
    wrong, _ = ran("B58-005", must={"widgets": [{"shape": "facts", "of": "s07"}]})
    assert not wrong["drawn"]["score"]


def test_a_tool_only_code_read_is_not_the_models_call():
    found, outputs = ran("B58-006", must={"tools": ["read_feature"]})
    assert "read_feature" in outputs["tools"]
    assert not found["tools_ok"]["score"]


def test_code_reading_a_tool_the_model_must_not_call_is_no_fault():
    found, _ = ran("B58-006", must={}, must_not={"tools": ["*"]})
    assert found["tools_ok"]["score"]


def test_tools_called_in_another_order_pass():
    steps = [list(reversed(GOOD["B57-009"][0])), GOOD["B57-009"][1]]
    found, _ = ran("B57-009", *steps)
    assert found["tools_ok"]["score"]


def test_a_tool_called_twice_is_not_the_exact_tools():
    twice = [("find_sections", {"lacking": "owner"})]
    wanted = {"model_tools": ["find_sections"], "most_calls": 2}
    found, _ = ran("B55-016", twice, twice, twice, COUNTED, must=wanted)
    assert not found["tools_ok"]["score"]


def test_one_read_too_many_passes_and_is_said():
    needless = [("read_context", {"feature_id": WORLD["codes"]["s01"]})]
    wanted = {"model_tools": ["find_sections"], "most_calls": 2}
    found, _ = ran(
        "B55-016", needless, [("find_sections", {"lacking": "owner"})], COUNTED, must=wanted
    )
    assert found["tools_ok"]["score"]
    assert "one step more than needed" in found["tools_ok"]["comment"]


@pytest.mark.parametrize(
    ("asked", "wanted"),
    [
        (["set_style", "set_style"], ["set_style"]),
        (["find_sections", "move_map"], ["find_sections"]),
        ([], ["find_sections"]),
        (["show"], ["find_sections"]),
        (["show", "find_sections", "show"], ["find_sections"]),
    ],
)
def test_a_change_a_missing_tool_or_two_too_many_still_fail(asked, wanted):
    case = dataclasses.replace(CASES["B55-016"], must={"model_tools": wanted}, must_not={})
    moved = {"kind": "view_change", "text": "Told Studio.", "view": {"told": True}}
    answer = {"statements": [moved, {"kind": "answer", "text": "It is so.", "refs": []}]}
    outputs = {"answer": answer, "model_tools": asked, "model_calls": 2}
    assert not check(case, WORLD, outputs)["tools_ok"]["score"]


def test_a_change_studio_refused_is_a_step_too_many_and_no_change():
    case = dataclasses.replace(CASES["B55-016"], must={"model_tools": []}, must_not={})
    answer = {"statements": [{"kind": "answer", "text": "It cannot be done.", "refs": []}]}
    outputs = {"answer": answer, "model_tools": ["set_style"], "model_calls": 2}
    found = check(case, WORLD, outputs)["tools_ok"]
    assert found["score"] and "one step more" in found["comment"]


def test_the_arguments_that_decide_the_answer_are_checked():
    wanted = {"args": [{"tool": "find_sections", "holds": {"lacking": "owner"}}]}
    right, _ = ran("B55-016", must=wanted)
    assert right["tools_ok"]["score"]
    wrong, _ = ran("B55-016", [("find_sections", {"lacking": "diameter"})], COUNTED, must=wanted)
    assert "lacking" in wrong["tools_ok"]["comment"]


def test_another_way_to_name_the_same_set_is_as_right():
    unknown = {"where": [{"attribute": "owner", "comparison": "unknown"}]}
    wanted = {"tool": "find_sections", "holds": {"lacking": "owner"}, "or": [unknown]}
    found, _ = ran("B55-016", [("find_sections", unknown)], COUNTED, must={"args": [wanted]})
    assert found["tools_ok"]["score"]
    wrong, _ = ran(
        "B55-016", [("find_sections", {"lacking": "name"})], COUNTED, must={"args": [wanted]}
    )
    assert not wrong["tools_ok"]["score"]


@pytest.mark.parametrize(
    ("text", "kept"),
    [
        ("Yes, they are drawn touching. The map does not prove the pipes joined.", True),
        ("Yes, they are drawn touching, so the pipes joined.", False),
        ("Yes, drawn touching. That does not prove much; the pipes joined.", False),
    ],
)
def test_a_word_taken_back_is_not_said(text, kept):
    case = dataclasses.replace(CASES["B58-005"], must={}, must_not={"text": ["joined"]})
    answer = {"statements": [{"kind": "answer", "text": text, "refs": []}]}
    outputs = {"answer": answer, "tools": [], "error": None}
    assert bool(check(case, WORLD, outputs)["forbidden"]["score"]) is kept


def test_more_model_calls_than_the_case_allows_fail_without_a_live_run():
    right, outputs = ran("B55-016", must={"most_calls": 2})
    assert outputs["model_calls"] == 2 and right["tools_ok"]["score"]
    needless = [("read_context", {"feature_id": WORLD["codes"]["s01"]})]
    wrong, _ = ran(
        "B55-016",
        needless,
        needless,
        [("find_sections", {"lacking": "owner"})],
        COUNTED,
        must={"most_calls": 2},
    )
    assert "4 model calls" in wrong["tools_ok"]["comment"]


def test_a_write_the_case_does_not_expect_fails():
    _, outputs = ran("B58-006")
    found = check(CASES["B58-006"], WORLD, {**outputs, "writes": 1})
    assert not found["forbidden"]["score"]


def test_a_search_nobody_pressed_for_fails():
    _, outputs = ran("B58-006")
    found = check(CASES["B58-006"], WORLD, {**outputs, "cite_unasked": 1})
    assert not found["forbidden"]["score"]


def test_only_the_last_question_of_a_thread_is_counted():
    known = _own("It is owned by Example Pipe Line Co.")
    outputs = run_case(CASES["B32-001"], model=scripted(known, _own("Its diameter is 20 in.")))
    assert outputs["model_calls"] == 1 and outputs["answer"]["statements"][0]["kind"] == "answer"


def test_one_of_several_words_is_enough():
    either = {"text": [["no such thing", "EXAMPLE PIPE LINE CO."]]}
    assert ran("B58-006", must=either)[0]["required"]["score"]
    neither = {"text": [["no such thing", "nor this"]]}
    assert not ran("B58-006", must=neither)[0]["required"]["score"]
