"""One record per case and repeat, written by the suite's test and read by the command.

DeepEval's own result file cannot tell a stale case, a crashed one and one left out
apart, so each test writes what it saw here, whatever happened to the case. The command
reads the folder back into the shape `gates.read` takes.
"""

import json
import os
from pathlib import Path
from typing import Any

from evals.ask import _entry, _meta, _text
from evals.cases import Case

# Set by the launcher: the folder this run's records go to.
FOLDER = "STUDIO_EVALS_RECORDS"


def of(
    case: Case, outputs: dict[str, Any], feedback: dict[str, Any], found: dict[str, Any]
) -> dict[str, Any]:
    """What one answer of a case came to. The keys the old runner kept are kept as they
    were; `metrics` and the fields under it are new."""
    stale = bool(outputs.get("stale"))
    return {
        "stale": stale,
        # A crash is not judged either: in a replay it is most often a recording that
        # no longer fits the code, and it is named in the report.
        "crashed": outputs.get("error") if not stale and outputs.get("answer") is None else None,
        "calls": outputs.get("calls", 0),
        "tokens_in": outputs.get("tokens_in", 0),
        "tokens_out": outputs.get("tokens_out", 0),
        "tokens_cached": outputs.get("tokens_cached", 0),
        "feedback": feedback,
        "answer": _text(outputs),
        "tools": outputs["tools"],
        "blocked": outputs.get("blocked", []),
        "seconds": outputs.get("seconds"),
        "first_step": outputs.get("first_step"),
        "model_seconds": outputs.get("model_seconds"),
        "call_seconds": outputs.get("call_seconds"),
        "metrics": found,
        "model_tools": outputs.get("model_tools", []),
        "model_calls": outputs.get("model_calls", 0),
        "cite_pressed": outputs.get("cite_pressed", 0),
        "cite_unasked": outputs.get("cite_unasked", 0),
    }


def write(case: Case, repeat: int, record: dict[str, Any]) -> None:
    folder = Path(os.environ[FOLDER])
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{case.id}.{repeat}.json").write_text(json.dumps(record, ensure_ascii=False))


def read(folder: Path, cases: list[Case], repeat: int, name: str, mode: str) -> dict[str, Any]:
    """The run, as `gates.read` takes it. A case the suite never reached has no record:
    that is a broken run, not a case to leave out, so it is an error."""
    out = {"meta": _meta(name, repeat, mode), "cases": {c.id: _entry(c) for c in cases}}
    for case in cases:
        for n in range(repeat):
            path = folder / f"{case.id}.{n}.json"
            if not path.exists():
                raise FileNotFoundError(f"the suite wrote no record for {case.id}, repeat {n}")
            out["cases"][case.id]["repeats"].append(json.loads(path.read_text()))
    return out
