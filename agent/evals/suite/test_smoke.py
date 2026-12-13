"""Five cases through DeepEval, to see what its tracing shows of the Agent.

Each case is answered by a scripted model (or by code alone), so the run is free. The
steps DeepEval saw are printed, and checked against what the Agent is known to do: the
graph's nodes, the reads code makes before the model, the model loop, each model call
and each tool call of the model's own.
"""

import pytest
from deepeval import assert_test
from deepeval.dataset import Golden
from deepeval.integrations.langchain import CallbackHandler
from deepeval.metrics import BaseMetric, StepEfficiencyMetric
from deepeval.models import DeepEvalBaseLLM
from deepeval.test_case import LLMTestCase
from deepeval.tracing import observe
from deepeval.tracing.context import current_trace_context
from deepeval.tracing.tracing import trace_manager
from deepeval.tracing.types import BaseSpan

from evals.cases import Case, load
from evals.run import run_case
from evals.world import load_world
from tests.support import scripted

CASES = {c.id: c for c in load(["B01", "B44"])}
SMALL = load_world("small")


def _unknown(code: str) -> dict:
    ref = {"key": "f1", "type": "feature", "id": SMALL["codes"][code]}
    text = "No source says who owns this section."
    return {"kind": "unknown", "text": text, "refs": [ref], "attribute": "owner"}


def _owner_fact(code: str) -> dict:
    claims = SMALL["features"][SMALL["codes"][code]]["claims"]
    owner = next(c for c in claims if c["attribute_key"] == "owner")
    ref = {"key": "c1", "type": "claim", "id": owner["id"]}
    text = "The owner is {c1.value}, {c1.period}."
    return {"kind": "fact", "text": text, "refs": [ref], "attribute": None}


# What the model says for each case; an empty script for a case code answers alone.
SCRIPTS = {
    "B01-001": [{"statements": [_unknown("s01")]}],
    "B01-002": [
        [("read_feature", {"feature_id": SMALL["codes"]["s02"]})],
        {"statements": [_owner_fact("s02")]},
    ],
    "B44-001": [],
    "B44-007": [],
    "B44-010": [],
}
# The steps each case must show, by "kind:name", in the order DeepEval lists them.
LOOP = ["AgentSpan:studio-agent", "BaseSpan:answer", "BaseSpan:studio-agent-loop"]
EXPECTED = {
    "B01-001": [*LOOP, "LlmSpan:ScriptedModel"],
    "B01-002": [
        "AgentSpan:studio-agent",
        "BaseSpan:answer",
        "ToolSpan:read_feature",  # read by code, before the model
        "BaseSpan:studio-agent-loop",
        "LlmSpan:ScriptedModel",
        "ToolSpan:read_feature",  # asked for by the model
        "LlmSpan:ScriptedModel",
    ],
    "B44-001": ["AgentSpan:studio-agent", "BaseSpan:take_question"],
    "B44-007": ["AgentSpan:studio-agent", "BaseSpan:take_question"],
    "B44-010": ["AgentSpan:studio-agent", "BaseSpan:take_question"],
}


def steps(span: BaseSpan) -> list[str]:
    """Every step under `span`, itself first, as "kind:name"."""
    return [
        f"{type(span).__name__}:{span.name}",
        *(s for child in span.children or [] for s in steps(child)),
    ]


def in_order(wanted: list[str], seen: list[str]) -> bool:
    rest = iter(seen)
    return all(step in rest for step in wanted)


class Answered(BaseMetric):
    """A check by code alone: the case was answered. Its reason names the kinds said."""

    threshold = 1.0

    def __init__(self, outputs: dict) -> None:
        self.outputs = outputs

    def measure(self, test_case: LLMTestCase, *args: object, **kwargs: object) -> float:
        answer = self.outputs.get("answer")
        self.success = bool(answer) and not self.outputs.get("error")
        self.score = 1.0 if self.success else 0.0
        kinds = [s["kind"] for s in (answer or {}).get("statements", [])]
        self.reason = self.outputs.get("error") or f"said: {', '.join(kinds)}"
        return self.score

    async def a_measure(self, test_case: LLMTestCase, *args: object, **kwargs: object) -> float:
        return self.measure(test_case)

    def is_successful(self) -> bool:
        return bool(self.success)

    @property
    def __name__(self) -> str:  # pyright: ignore[reportIncompatibleMethodOverride] - DeepEval names a metric this way
        return "Answered"


@observe(name="case")
def ask(case: Case) -> dict:
    """One case, every graph run of it under one step, as the suite will run them."""
    return run_case(case, model=scripted(*SCRIPTS[case.id]), callbacks=[CallbackHandler()])


@pytest.mark.parametrize("case_id", list(SCRIPTS))
def test_deepeval_sees_the_agents_steps(case_id: str) -> None:
    case = CASES[case_id]
    outputs = ask(case)
    trace = current_trace_context.get()
    assert trace is not None
    seen = [s for root in trace.root_spans for s in steps(root)]
    print(f"\n{case_id} ({case.question['words']}):\n  " + "\n  ".join(seen))
    assert in_order(EXPECTED[case_id], seen), seen
    if not SCRIPTS[case_id]:
        assert not any(s.startswith("LlmSpan") for s in seen), "code alone answers an edit"
    assert_test(
        golden=Golden(input=case.question["words"], multimodal=False), metrics=[Answered(outputs)]
    )


class _Stop(Exception):
    """Raised by the fake judge once it has the prompt."""


class FakeJudge(DeepEvalBaseLLM):
    """A judge that keeps the prompt it was sent and answers nothing."""

    def __init__(self) -> None:
        self.prompts: list[str] = []
        super().__init__("fake-judge")

    def load_model(self, *args: object, **kwargs: object) -> "FakeJudge":
        return self

    def generate(self, prompt: str, *args: object, **kwargs: object) -> str:
        self.prompts.append(prompt)
        raise _Stop

    async def a_generate(self, prompt: str, *args: object, **kwargs: object) -> str:
        return self.generate(prompt)

    def get_model_name(self, *args: object, **kwargs: object) -> str:
        return "fake-judge"


def test_the_wasted_steps_judge_is_sent_the_steps_of_the_case() -> None:
    """The judged metrics come later and are measured outside the assertion. This one
    reads only the trace, so the test case has to carry it: filled from the case's own
    step, the prompt names the Agent's steps."""
    case = CASES["B01-002"]
    outputs = ask(case)
    trace = current_trace_context.get()
    assert trace is not None
    whole_case = next(
        s for root in trace.root_spans for s in [root, *root.children] if s.name == "case"
    )
    test_case = LLMTestCase(input=case.question["words"], actual_output=str(outputs["answer"]))
    test_case._trace_dict = trace_manager.create_nested_spans_dict(whole_case)
    judge = FakeJudge()
    with pytest.raises(_Stop):
        StepEfficiencyMetric(model=judge, async_mode=False).measure(
            test_case, _show_indicator=False
        )
    assert "studio-agent-loop" in judge.prompts[0] and "read_feature" in judge.prompts[0]
