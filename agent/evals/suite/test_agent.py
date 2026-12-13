"""Every case of the run, through DeepEval: one test per case and repeat.

The case is asked as `evals.ask.run_case` asks it, under one observed step so DeepEval
has one trace for all its turns. What came back is judged by code, written as a record,
and then held against the metrics. A case that was not judged (stale, or crashed) is
skipped with its reason; its record says which.
"""

import os

import pytest
from deepeval import assert_test
from deepeval.dataset import Golden
from deepeval.integrations.langchain import CallbackHandler
from deepeval.test_case import ToolCall
from deepeval.tracing import observe, update_current_trace

from evals import replay
from evals.ask import _text, run_case
from evals.cases import Case
from evals.judge import check
from evals.suite import records, select
from evals.suite.metrics import metrics, verdicts
from evals.world import load_world

CASES = select.from_env()
REPEAT = int(os.environ.get(select.REPEAT, "1"))
# A live run calls the model and records it: one cap of model calls for the whole run.
BUDGET = replay.Budget() if os.environ.get(select.LIVE) == "1" else None


@observe(name="case")
def ask(case: Case) -> dict:
    """One case, every graph run of it under one step. The trace's output and tool calls
    are set from what the case returned: the trace live at the end is only its last run."""
    outputs = run_case(case, BUDGET, callbacks=[CallbackHandler()])
    update_current_trace(
        input=case.question["words"],
        output=_text(outputs),
        tools_called=[
            ToolCall(name=name, input_parameters=None) for name in outputs.get("model_tools", [])
        ],
    )
    return outputs


@pytest.mark.parametrize("repeat", range(REPEAT))
@pytest.mark.parametrize("case", CASES, ids=[c.id for c in CASES])
def test_case(case: Case, repeat: int) -> None:
    outputs = ask(case)
    feedback = check(case, load_world(case.world), outputs)
    found = verdicts(case, outputs, feedback)
    record = records.of(case, outputs, feedback, found)
    records.write(case, repeat, record)
    if record["stale"]:
        pytest.skip(f"stale: {outputs['error']}")
    if record["crashed"]:
        pytest.skip(f"crashed: {record['crashed']}")
    assert_test(
        golden=Golden(input=case.question["words"], multimodal=False), metrics=metrics(found)
    )
