"""The cases as a LangSmith dataset, and a judged run as an experiment on it."""

import os
from typing import Any

from evals.cases import Case, load, load_core
from evals.gates import judged

DATASET = "studio-agent-cases"


def _example(case) -> dict[str, Any]:
    return {
        "id": case.example_id,
        "inputs": {"case": case.id, "words": case.question["words"], "world": case.world},
        "outputs": {"must": case.must, "must_not": case.must_not},
        "metadata": {
            "behaviour": case.behaviour,
            "labeled_by": case.labeled_by,
            "reviewed": case.labeled_by == "person",
            "kind": case.kind,
            "scenario": case.scenario,
            "note": case.note,
        },
        "split": [case.split, case.behaviour],
    }


def sync(client) -> int:
    if not client.has_dataset(dataset_name=DATASET):
        client.create_dataset(
            DATASET, description="Use cases for the Studio Agent. Invented data only."
        )
    dataset = client.read_dataset(dataset_name=DATASET)
    have = {str(e.id) for e in client.list_examples(dataset_id=dataset.id)}
    cases = [*load(), *load_core()]
    new = [_example(c) for c in cases if c.example_id not in have]
    old = [_example(c) for c in cases if c.example_id in have]
    if new:
        client.create_examples(dataset_id=dataset.id, examples=new)
    if old:
        client.update_examples(dataset_id=dataset.id, updates=old)
    return len(cases)


def upload(result: dict[str, Any], cases: list[Case], client) -> str | None:
    """Put a run that is already judged into LangSmith as an experiment on the dataset.

    Nothing is asked again: the target hands back each case's answer from this run and
    the evaluator its feedback, so the upload costs no model call and changes no verdict.
    Only judged cases go up. Returns the experiment's name, or None when none was judged."""
    import threading

    # An experiment names its own destination; the agent's address must not be beside it.
    for variable in ("LANGSMITH_AGENT_ID", "LANGSMITH_AGENT_ENVIRONMENT", "LANGSMITH_PROJECT"):
        os.environ.pop(variable, None)
    up = [c for c in cases if judged(result["cases"][c.id])]
    if not up:
        return None  # an empty id list filters nothing: the whole dataset would come back
    sync(client)
    lock, handed = threading.Lock(), {c.id: 0 for c in up}
    examples = [
        e
        for e in client.list_examples(dataset_name=DATASET, example_ids=[c.example_id for c in up])
        if e.inputs.get("case") in handed
    ]

    def target(inputs: dict[str, Any]) -> dict[str, Any]:
        with lock:
            n = handed[inputs["case"]]
            handed[inputs["case"]] += 1
        r = result["cases"][inputs["case"]]["repeats"][n]
        return {"answer": r["answer"], "tools": r["tools"], "repeat": n}

    def evaluator(run, example) -> dict[str, Any]:
        r = result["cases"][example.inputs["case"]]["repeats"][(run.outputs or {}).get("repeat", 0)]
        return {
            "results": [
                {"key": key, "score": int(value["score"]), "comment": value.get("comment", "")}
                for key, value in r["feedback"].items()
            ]
        }

    meta = result["meta"]
    experiment = client.evaluate(
        target,
        data=examples,
        evaluators=[evaluator],
        num_repetitions=meta["repeat"],
        experiment_prefix=f"{meta['name']}-{meta['mode']}",
        metadata={k: meta[k] for k in ("model", "commit", "prompt", "mode")},
        max_concurrency=1,
    )
    return experiment.experiment_name
