"""Counts, distances and unknowns the judge must let through when true, and only then."""

import dataclasses

import pytest

from evals.cases import load_core
from evals.judge import check
from evals.world import load_world

WORLD = load_world("small")
CASES = {c.id: c for c in load_core()}


def untrue(case_id: str, text: str) -> bool:
    case = dataclasses.replace(CASES[case_id], must={}, must_not={})
    answer = {"statements": [{"kind": "answer", "text": text, "refs": []}]}
    return not check(case, WORLD, {"answer": answer, "model_calls": 1})["no_ungrounded"]["score"]


@pytest.mark.parametrize(
    ("case", "right", "wrong"),
    [
        (
            "C3-023",
            "You would see 7 of the 20 sections in the network.",
            "You would see 6 of the 20 sections in the network.",
        ),
        (
            "C3-025",
            "Sections in Nevada: 0 of the 20 in the network.",
            "Sections in Nevada: 4 of the 20 in the network.",
        ),
        (
            "C3-019",
            "The other three are about 18 km or more away.",
            "The other three are about 45 km or more away.",
        ),
        (
            "C1-020",
            "Example trunk line has an owner, but no operator is recorded for the pipeline.",
            "Example trunk line is operated by Sample Gas Co.",
        ),
        (
            "C1-002",
            "Example Pipe Line Co. is the only named owner.",
            "The largest is named Checkers trunk line.",
        ),
        (
            "C1-013",
            "These are leads. Check whether that holds here.",
            "These are leads. Checkers Gas Co. holds here.",
        ),
    ],
)
def test_a_true_line_passes_and_its_untrue_twin_does_not(case, right, wrong):
    assert not untrue(case, right)
    assert untrue(case, wrong)


def test_a_count_in_a_state_does_not_back_a_count_of_a_fact():
    assert untrue("C3-023", "7 of the 20 sections have no known diameter.") == untrue(
        "C3-022", "7 of the 20 sections have no known diameter."
    )


def test_none_in_a_state_that_has_some_is_untrue():
    assert untrue("C3-023", "There are 0 in Colorado.")


def test_a_word_of_codes_own_lead_may_open_a_sentence_and_a_name_may_not():
    assert not untrue("C1-013", "These are leads. Worth checking for this one.")
    assert untrue("C1-013", "These are leads. Worthington Gas Co. holds here.")
