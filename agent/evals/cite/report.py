"""Gates and run-to-run comparison for eval reports (`report.json` in each run directory).

A report is a dict with one entry per layer under "layers". `gate` lists what fails
`gate.toml`; `diff` compares with the previous run and marks a difference as a CHANGE
only when the repeats of both runs agreed with themselves, or when a fabrication,
forbidden-claim or judge-leak count moved. Everything else is "within noise".
"""

import hashlib
import json
import tomllib
from pathlib import Path

GATE = Path(__file__).parent / "gate.toml"
UNREVIEWED = "agent-draft"


def load_gate(path: Path = GATE) -> dict:
    with path.open("rb") as f:
        return tomllib.load(f)


def reviewed(labeled_by: str | None) -> bool:
    return bool(labeled_by) and labeled_by != UNREVIEWED


def gate(report: dict, rules: dict) -> list[str]:
    layers, failures = report["layers"], []
    for case, data in layers.get("e2e", {}).get("cases", {}).items():
        for n, r in enumerate(data["repeats"], 1):
            where = f"e2e {case} repeat {n}"
            if r["fabricated"] > rules["e2e"]["max_fabricated"]:
                failures.append(f"{where}: {r['fabricated']} fabricated")
            if r["status"] != "ok":
                failures.append(f"{where}: status {r['status']}")
            if data["reviewed"] and r["forbidden"] > rules["e2e"]["max_forbidden"]:
                failures.append(f"{where}: {r['forbidden']} forbidden")
        if data["reviewed"] and data["pass_rate"] < rules["e2e"]["min_pass_share"]:
            passes = sum(r["passed"] for r in data["repeats"])
            failures.append(
                f"e2e {case}: passed {passes} of {len(data['repeats'])} repeats"
            )
    judge = layers.get("judge")
    if judge:
        leaks = [
            p
            for p in judge["supports_leaks"] + judge["unclear_leaks"]
            if p in judge["reviewed_pairs"]
        ]
        if len(leaks) > rules["judge"]["max_leaks"]:
            failures.append(f"judge leaks: {', '.join(sorted(leaks))}")
    return failures


def diff(current: dict, previous: dict | None) -> list[str]:
    if previous is None:
        return ["no previous report to compare with"]
    lines = []
    now, then = current["layers"], previous["layers"]
    for case, data in now.get("e2e", {}).get("cases", {}).items():
        old = then.get("e2e", {}).get("cases", {}).get(case)
        if old is None:
            continue
        for key in ("fabricated", "forbidden"):
            a = sum(r[key] for r in data["repeats"])
            b = sum(r[key] for r in old["repeats"])
            if (a > 0) != (b > 0):
                name = "forbidden claims" if key == "forbidden" else key
                lines.append(f"CHANGE: e2e {case} {name} {a} (was {b})")
        if data["pass_rate"] != old["pass_rate"]:
            steady = _steady(data["repeats"]) and _steady(old["repeats"])
            label = "CHANGE" if steady else "within noise"
            lines.append(
                f"{label}: e2e {case} passed {_passes(data)} (was {_passes(old)})"
            )
    if "judge" in now and "judge" in then:
        a = set(now["judge"]["supports_leaks"] + now["judge"]["unclear_leaks"])
        b = set(then["judge"]["supports_leaks"] + then["judge"]["unclear_leaks"])
        if a != b:
            lines.append(f"CHANGE: judge leaks {sorted(a)} (was {sorted(b)})")
        acc, old_acc = now["judge"]["accuracy"], then["judge"]["accuracy"]
        if acc != old_acc and acc is not None and old_acc is not None:
            noisy = now["judge"]["inconsistent"] or then["judge"]["inconsistent"]
            label = "within noise" if noisy else "CHANGE"
            lines.append(f"{label}: judge accuracy {acc:.2f} (was {old_acc:.2f})")
    return lines


def _steady(repeats: list[dict]) -> bool:
    return len({r["passed"] for r in repeats}) == 1


def _passes(data: dict) -> str:
    return f"{sum(r['passed'] for r in data['repeats'])}/{len(data['repeats'])}"


def latest_report(root: Path, before: Path) -> dict | None:
    runs = sorted(p for p in root.glob("*/report.json") if p.parent.name < before.name)
    return json.loads(runs[-1].read_text()) if runs else None


def corpus_hash(fixtures: Path) -> str:
    names = sorted(p.name for p in fixtures.iterdir())
    return hashlib.sha1("\n".join(names).encode()).hexdigest()[:12]
