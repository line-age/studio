"""The saved baseline: where it is, reading it, and moving it to a run."""

import json
from pathlib import Path
from typing import Any

from evals.gates import failed_checks, judged, passed

HERE = Path(__file__).parent

BASELINE = HERE / "baseline.json"


def load_baseline(path: Path | None = None) -> dict[str, Any] | None:
    path = path or BASELINE
    return json.loads(path.read_text()) if path.exists() else None


class BaselineRefused(Exception):
    """The baseline was not moved, and why."""


def update_baseline(
    result: dict[str, Any],
    report: dict[str, Any],
    baseline: dict[str, Any] | None,
    because: str | None,
    path: Path | None = None,
) -> None:
    """Move the baseline to this run. Free when nothing regressed; a case that passed and
    now fails needs `because`; refused while any honesty count is not 0. A case this run
    did not judge keeps what the baseline had for it; a run that judged nothing moves
    nothing."""
    if not report["judged"]:
        raise BaselineRefused("no case was judged, so there is nothing to move it to")
    dishonest = sorted({c for ids in report["honest"].values() for c in ids})
    if dishonest:
        raise BaselineRefused(f"an honesty count is not 0 ({' '.join(dishonest)})")
    now_failing = (report["compare"] or {}).get("now_failing", [])
    if now_failing and not because:
        raise BaselineRefused(
            f"{' '.join(now_failing)} passed and now fail{'s' * (len(now_failing) == 1)}: "
            'say why with --because "<case>: <why>"'
        )
    cases = dict((baseline or {}).get("cases", {}))
    for cid, case in result["cases"].items():
        if judged(case):
            cases[cid] = {
                "passed": passed(case),
                "failed": failed_checks(case),
                "fallback": any(cid in ids for ids in report["fallbacks"].values()),
            }
    meta = result["meta"]
    live = (baseline or {}).get("live")
    if report["live"] and meta["name"] == "full":
        live = {
            "date": meta["at"][:10],
            "commit": meta["commit"],
            "model": meta["model"],
            "prompt": meta["prompt"],
            "seconds": {k: round(v, 1) for k, v in report["live"]["speed"].items()},
            "timing": {
                k: round(v, 2) for k, v in report["live"]["timing"].items() if v is not None
            },
            "calls": report["live"]["calls"],
            "calls_per_question": round(report["live"]["calls"] / report["live"]["questions"], 2)
            if report["live"]["questions"]
            else None,
            "cost_per_answer": round(report["live"]["cost_per_answer"], 4)
            if report["live"]["cost_per_answer"] is not None
            else None,
            "cost": round(report["live"]["cost"], 2)
            if report["live"]["cost"] is not None
            else None,
        }
    moved = {"date": meta["at"][:10], "commit": meta["commit"]}
    if because:
        moved["because"] = because
    out = {"moved": moved, "live": live, "cases": dict(sorted(cases.items()))}
    (path or BASELINE).write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
