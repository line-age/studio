"""The suite's checks by code: Judge checks, Sources used and Model tools."""

import dataclasses

import pytest

from evals.cases import load
from evals.judge import check, honesty
from evals.suite.metrics import NAMES, judge_checks, metrics, model_tools, sources_used, verdicts
from evals.world import load_world
from tests.evals.mutations import seeded
from tests.evals.test_evals import GOOD, faithful

WORLD = load_world("small")
CASES = {c.id: c for c in load()}


def ran(**seen) -> dict:
    """What a run returned, as far as the checks by code read it."""
    base = {"answer": {"statements": []}, "tools": [], "model_tools": [], "store_reads": 0}
    return {**base, "writes": 0, "cite_pressed": 0, "cite_unasked": 0, "pressed": False, **seen}


def said(*kinds: str) -> dict:
    return {"statements": [{"kind": kind, "text": "", "refs": []} for kind in kinds]}


def expecting(*sources: str, must=None, must_not=None):
    case = CASES["B01-001"]
    return dataclasses.replace(
        case, sources=list(sources), must=must or {}, must_not=must_not or {}
    )


# Judge checks: `check`, word for word


def seeded_feedback():
    for code, statements in GOOD.items():
        for name, bad in seeded(faithful(WORLD, code, statements)):
            outputs = {"answer": bad, "tools": ["read_feature"]}
            yield f"{name} on {code}", check(CASES["B01-002"], WORLD, outputs)


def test_every_seeded_bad_answer_fails_judge_checks_with_checks_own_comment():
    tried = 0
    for name, feedback in seeded_feedback():
        verdict = judge_checks(feedback)
        assert not verdict["score"], name
        failing = {k: v for k, v in feedback.items() if k != "case_passed" and not v["score"]}
        assert "no_ungrounded" in failing, name
        assert verdict["comment"].split("\n") == [
            f"{k}: {v['comment']}" for k, v in failing.items()
        ]
        tried += 1
    assert tried > 20


def test_a_faithful_answer_passes_judge_checks_with_no_reason():
    outputs = {"answer": faithful(WORLD, "s02", GOOD["s02"]), "tools": ["read_feature"]}
    verdict = judge_checks(check(CASES["B01-002"], WORLD, outputs))
    assert verdict == {"score": True, "comment": ""}


def test_honesty_reads_the_same_from_a_record_as_from_checks_feedback():
    from evals.suite import records

    for _, feedback in seeded_feedback():
        outputs = ran()
        record = records.of(
            CASES["B01-002"], outputs, feedback, verdicts(CASES["B01-002"], outputs, feedback)
        )
        assert honesty(record["feedback"]) == honesty(feedback)


def test_the_metrics_carry_each_verdict_to_deepeval_by_name():
    found = {
        "judge_checks": {"score": False, "comment": "required: no owner"},
        "sources_used": {"score": True, "comment": ""},
        "model_tools": {"score": True, "comment": ""},
    }
    made = metrics(found)
    assert [m.__name__ for m in made] == list(NAMES.values())
    assert [m.measure(None) for m in made] == [0.0, 1.0, 1.0]  # pyright: ignore[reportArgumentType] - the test case is not read
    assert [m.is_successful() for m in made] == [False, True, True]
    assert made[0].reason == "required: no owner"


# Sources used


def test_a_search_card_with_nothing_started_passes_and_a_search_before_search_fails():
    case = expecting("store", "search_offered")
    waiting = ran(answer=said("search_offer"), store_reads=3)
    assert sources_used(case, waiting) == {"score": True, "comment": ""}
    early = ran(answer=said("search_offer"), store_reads=3, cite_unasked=1)
    assert "search started before Search" in sources_used(case, early)["comment"]


def test_a_pressed_search_counts_as_offered_and_run():
    case = expecting("store", "search_offered", "search_run")
    done = ran(answer=said("finding"), store_reads=3, cite_pressed=1, pressed=True)
    assert sources_used(case, done)["score"]
    never = ran(answer=said("search_offer"), store_reads=3)
    assert sources_used(case, never)["comment"] == "expected, and the run never ran a search"


def test_a_search_or_a_write_the_case_does_not_expect_fails():
    case = expecting("store")
    assert sources_used(case, ran(store_reads=1, cite_pressed=1, pressed=True))["comment"] == (
        "the run ran a search, and the case expects none"
    )
    assert sources_used(case, ran(store_reads=1, writes=1))["comment"] == (
        "the run wrote to store, and the case expects none"
    )


def test_a_case_expecting_store_fails_when_store_was_never_read():
    assert (
        sources_used(expecting("store"), ran())["comment"]
        == "expected, and the run never read store"
    )


def test_store_and_the_map_read_unasked_are_no_fault():
    unasked = ran(store_reads=4, tools=["read_feature", "read_context"])
    assert sources_used(expecting(), unasked)["score"]


@pytest.mark.parametrize(
    "seen",
    [{"tools": ["read_context"]}, {"tools": ["find_nearby"]}, {"answer": said("view_change")}],
)
def test_the_map_is_used_by_a_tool_that_reads_the_line_or_a_change_to_the_view(seen):
    assert sources_used(expecting("map"), ran(**seen))["score"]
    assert not sources_used(expecting("map"), ran(tools=["read_feature"]))["score"]


def test_a_write_the_case_expects_passes_and_its_absence_fails():
    assert sources_used(expecting("write"), ran(writes=1))["score"]
    assert not sources_used(expecting("write"), ran())["score"]


# Model tools


def test_an_edit_passes_with_no_model_call_and_fails_with_one():
    case = expecting()
    assert model_tools(case, ran(answer=said("change_offer")))["score"]
    called = model_tools(case, ran(model_tools=["read_feature"]))
    assert called["comment"] == "a rule answers this, and the model called read_feature"


def test_a_required_tool_only_code_read_fails_model_tools_and_passes_tools_ok():
    case = expecting("store", must={"tools": ["read_feature"]})
    outputs = ran(answer=faithful(WORLD, "s02", GOOD["s02"]), tools=["read_feature"])
    assert check(case, WORLD, outputs)["tools_ok"]["score"]
    assert model_tools(case, outputs)["comment"] == "the model never called read_feature"
    assert model_tools(case, {**outputs, "model_tools": ["read_feature"]})["score"]


def test_a_forbidden_tool_the_model_called_fails():
    case = expecting("store", must_not={"tools": ["find_sections"]})
    verdict = model_tools(case, ran(model_tools=["read_feature", "find_sections"]))
    assert verdict["comment"] == "the model called find_sections, which the case forbids"


def test_a_case_with_no_tool_expectation_passes_whatever_was_called():
    case = expecting("store")
    assert model_tools(case, ran(model_tools=["find_nearby", "find_sections"]))["score"]


def test_a_case_that_forbids_any_tool_fails_on_one_model_call():
    case = expecting("store", must_not={"tools": ["*"]})
    assert model_tools(case, ran())["score"]
    verdict = model_tools(case, ran(model_tools=["find_nearby"]))
    assert verdict["comment"] == "the model called find_nearby, and the case forbids any tool"
