"""Temporary: the suite judges an answer exactly as the old runner does.

One answer is given to both: `evals.run.run_local` (the old runner) and the suite's
record with its Judge checks metric. The eight checks and `case_passed` must be equal,
score and comment. Until every case has a recording this runs on scripted good answers
and on seeded bad ones; it is deleted when the old runner is.
"""

import pytest

from evals import run
from evals.cases import load
from evals.judge import check
from evals.suite import records
from evals.suite.metrics import verdicts
from evals.world import load_world
from tests.evals.mutations import seeded
from tests.evals.test_scenario_cases import GOOD, answered

WORLD = load_world("small")
CASES = {c.id: c for c in load()}


def both(case_id: str, outputs: dict, monkeypatch) -> tuple[dict, dict]:
    """The same answer as the old runner keeps it and as the suite records it."""
    case = CASES[case_id]
    monkeypatch.setattr(run, "run_case", lambda case, budget=None: outputs)
    [old] = run.run_local([case], 1, "parity")["cases"][case_id]["repeats"]
    feedback = check(case, WORLD, outputs)
    return old, records.of(case, outputs, feedback, verdicts(case, outputs, feedback))


@pytest.mark.parametrize("case_id", sorted(GOOD))
def test_a_good_answer_is_judged_the_same_by_both(case_id, monkeypatch):
    old, new = both(case_id, answered(case_id), monkeypatch)
    assert new["feedback"] == old["feedback"]
    assert {k: new[k] for k in old} == old  # every field the old runner kept, unchanged
    assert new["metrics"]["judge_checks"]["score"] == old["feedback"]["case_passed"]["score"]


@pytest.mark.parametrize("case_id", ["B50-002", "B50-003", "B51-002"])
def test_a_seeded_bad_answer_is_judged_the_same_by_both(case_id, monkeypatch):
    good = answered(case_id)
    tried = 0
    for _, bad in seeded(good["answer"]):
        old, new = both(case_id, {**good, "answer": bad}, monkeypatch)
        assert new["feedback"] == old["feedback"]
        failing = [k for k, v in old["feedback"].items() if k != "case_passed" and not v["score"]]
        said = new["metrics"]["judge_checks"]["comment"].split("\n")
        assert said == [f"{k}: {old['feedback'][k]['comment']}" for k in failing]
        tried += 1
    assert tried
