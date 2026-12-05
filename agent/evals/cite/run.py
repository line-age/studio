"""Run eval layers, apply the gates and compare with the previous run.

    uv run --env-file .env python -m evals.cite.run --layer judge --repeat 3
    uv run --env-file .env python -m evals.cite.run --layer e2e --repeat 3 [--case ID] [--live]
    (the e2e layer here runs locally; `python -m evals.cite.experiment` runs it in LangSmith)
    uv run --env-file .env python -m evals.cite.run --layer all --repeat 3

Both layers call the real model and cost money: ask before running one. By default pages
are read from the recorded documents only; --live fetches from the sources too. The
model's own web search runs in either mode. Each run writes
.data/evals/<run>/report.json (plus each case's result) and exits non-zero when a gate
in evals/gate.toml fails.
"""

import argparse
import json
import sys
from datetime import datetime
from pathlib import Path

from evals.cite.experiment import print_e2e, run_local
from evals.cite.judge_eval import evaluate_judge, load_pairs
from evals.cite.report import corpus_hash, diff, gate, latest_report, load_gate, reviewed
from src.cite.models import cite_session
from src.cite.settings import DATA, FIXTURE_WEB, PRICES

CASES = Path(__file__).parent / "data" / "e2e.jsonl"
LAYERS = ("judge", "e2e")


def load_cases(only: str | None = None) -> list[dict]:
    cases = [
        json.loads(line) for line in CASES.read_text().splitlines() if line.strip()
    ]
    if only:
        cases = [c for c in cases if c["id"] == only]
        if not cases:
            raise SystemExit(f"no case {only!r} in {CASES.name}")
    return cases


def run_judge(ctx, repeat: int) -> dict:
    pairs = load_pairs()
    report = evaluate_judge(ctx.judge, ctx.source, pairs, repeat)
    return {
        **report.model_dump(),
        "passed": report.passed,
        "reviewed_pairs": [p["id"] for p in pairs if reviewed(p.get("labeled_by"))],
        "usd": usd(report.usage),
    }


def usd(usage: dict[str, dict[str, int]]) -> float | None:
    total = 0.0
    for model, tokens in usage.items():
        price = PRICES.get(model.split(":")[-1])
        if price is None:
            return None
        total += (
            tokens["input_tokens"] * price[0] + tokens["output_tokens"] * price[1]
        ) / 1e6
    return round(total, 4)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--layer", choices=[*LAYERS, "all"], default="e2e")
    parser.add_argument("--repeat", type=int, default=1)
    parser.add_argument("--case")
    parser.add_argument(
        "--live", action="store_true", help="fetch pages from the sources too"
    )
    args = parser.parse_args()
    layers = LAYERS if args.layer == "all" else (args.layer,)
    root = DATA / "evals"
    out = root / datetime.now().strftime("%Y%m%d-%H%M%S")
    cases = load_cases(args.case)
    report = {
        "run": out.name,
        "mode": "live" if args.live else "recorded documents",
        "corpus": None if args.live else corpus_hash(FIXTURE_WEB),
        "repeat": args.repeat,
        "layers": {},
    }
    if "judge" in layers or "e2e" in layers:
        with cite_session(offline=not args.live) as ctx:
            report["models"] = ctx.models
            if "judge" in layers:
                report["layers"]["judge"] = run_judge(ctx, args.repeat)
            if "e2e" in layers:
                report["layers"]["e2e"] = run_local(ctx, cases, args.repeat, out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(json.dumps(report, indent=2, default=str))
    failures = gate(report, load_gate())
    print_report(report)
    print("\nCompared with the previous run:")
    for line in diff(report, latest_report(root, out)):
        print(f"  {line}")
    print(f"\nGate: {'FAIL' if failures else 'pass'} -> {out / 'report.json'}")
    for failure in failures:
        print(f"  {failure}")
    return 1 if failures else 0


def print_report(report: dict) -> None:
    layers = report["layers"]
    print(
        f"Evals ({report['mode']}, {report.get('models', {}).get('agent', 'no model')})"
    )
    if "judge" in layers:
        j = layers["judge"]
        acc = "-" if j["accuracy"] is None else f"{j['accuracy']:.2f}"
        unclear = "-" if j["unclear_rate"] is None else f"{j['unclear_rate']:.2f}"
        print(f"\njudge  accuracy {acc}, unclear {unclear}, ${j['usd']}")
        print(
            f"  leaks (supports) {j['supports_leaks']}  leaks (unclear) {j['unclear_leaks']}"
        )
        print(
            f"  inconsistent across repeats {j['inconsistent']}  errors {j['errors']}"
        )
        for label, verdicts in j["confusion"].items():
            print(f"  labeled {label:<17} -> {verdicts}")
        print(f"  reviewed pairs {len(j['reviewed_pairs'])}")
    if "e2e" in layers:
        print()
        print_e2e(layers["e2e"])


if __name__ == "__main__":
    sys.exit(main())
