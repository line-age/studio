"""The checks by code, in DeepEval's shape. None calls a model.

- Judge checks: the eight checks of `judge.check`, from one call, word for word.
- Sources used: whether the run used what the case expects (`sources`), and never
  started a search that nobody pressed Search for.
- Model tools: the case's required and forbidden tools, held against the tools the
  model itself asked for, apart from the reads code makes first.

Each takes what it judges when it is made, and reads nothing from DeepEval's test case.
"""

from typing import Any

from deepeval.metrics import BaseMetric
from deepeval.test_case import LLMTestCase

from evals.cases import Case

# Tools and statements that work from the traced line: towns, states, distance, editions.
MAP_TOOLS = frozenset({"read_context", "find_nearby", "sections_together"})
MAP_KINDS = frozenset({"worked_out", "view_change"})
# Sources a run must not use unless the case expects them. Store and the map are read by
# code for anything attached, whatever is asked, so using them unasked is no fault.
ONLY_IF_EXPECTED = ("search_run", "write")
WORDS = {
    "store": "read store",
    "map": "worked from the map",
    "search_offered": "offered a search",
    "search_run": "ran a search",
    "write": "wrote to store",
}


def used(outputs: dict[str, Any]) -> set[str]:
    """What a run used, read from what `run_case` returned."""
    statements = (outputs.get("answer") or {}).get("statements") or []
    kinds = {s["kind"] for s in statements}
    searched = outputs.get("cite_pressed", 0) + outputs.get("cite_unasked", 0)
    seen = {
        "store": outputs.get("store_reads", 0) > 0,
        "map": bool(MAP_TOOLS & set(outputs.get("tools") or []) or MAP_KINDS & kinds),
        "search_offered": "search_offer" in kinds or bool(outputs.get("pressed")),
        "search_run": searched > 0,
        "write": outputs.get("writes", 0) > 0,
    }
    return {source for source, yes in seen.items() if yes}


def sources_used(case: Case, outputs: dict[str, Any]) -> dict[str, Any]:
    expected, seen = set(case.sources or []), used(outputs)
    problems = []
    if outputs.get("cite_unasked", 0):
        problems.append("search started before Search")
    problems += [f"expected, and the run never {WORDS[s]}" for s in sorted(expected - seen)]
    problems += [
        f"the run {WORDS[s]}, and the case expects none"
        for s in ONLY_IF_EXPECTED
        if s in seen - expected
    ]
    return {"score": not problems, "comment": "; ".join(problems)}


def model_tools(case: Case, outputs: dict[str, Any]) -> dict[str, Any]:
    asked = list(outputs.get("model_tools") or [])
    problems = [
        f"the model never called {tool}" for tool in case.must.get("tools", []) if tool not in asked
    ]
    for tool in case.must_not.get("tools", []):
        if tool == "*" and asked:
            problems.append(f"the model called {', '.join(asked)}, and the case forbids any tool")
        elif tool in asked:
            problems.append(f"the model called {tool}, which the case forbids")
    if case.sources == [] and asked:
        problems.append(f"a rule answers this, and the model called {', '.join(asked)}")
    return {"score": not problems, "comment": "; ".join(problems)}


def judge_checks(feedback: dict[str, Any]) -> dict[str, Any]:
    """One verdict over the eight checks; the reason is each failing key with `check`'s
    own comment."""
    failing = [
        f"{key}: {value['comment']}"
        for key, value in feedback.items()
        if key != "case_passed" and not value["score"]
    ]
    return {"score": bool(feedback["case_passed"]["score"]), "comment": "\n".join(failing)}


class Verdict(BaseMetric):
    """A verdict worked out by code before the metric is made: a score and its reason."""

    threshold = 1.0

    def __init__(self, name: str, verdict: dict[str, Any]) -> None:
        self.name, self.verdict = name, verdict

    def measure(self, test_case: LLMTestCase, *args: object, **kwargs: object) -> float:
        self.success = bool(self.verdict["score"])
        self.score = 1.0 if self.success else 0.0
        self.reason = self.verdict["comment"]
        return self.score

    async def a_measure(self, test_case: LLMTestCase, *args: object, **kwargs: object) -> float:
        return self.measure(test_case)

    def is_successful(self) -> bool:
        return bool(self.success)

    @property
    def __name__(self) -> str:  # pyright: ignore[reportIncompatibleMethodOverride] - DeepEval names a metric this way
        return self.name


# The record's key for each metric, and the name DeepEval shows.
NAMES = {
    "judge_checks": "Judge checks",
    "sources_used": "Sources used",
    "model_tools": "Model tools",
}


def verdicts(case: Case, outputs: dict[str, Any], feedback: dict[str, Any]) -> dict[str, Any]:
    return {
        "judge_checks": judge_checks(feedback),
        "sources_used": sources_used(case, outputs),
        "model_tools": model_tools(case, outputs),
    }


def metrics(found: dict[str, Any]) -> list[BaseMetric]:
    return [Verdict(NAMES[key], verdict) for key, verdict in found.items()]
