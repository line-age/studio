"""Use-case eval (L3): a section goes in, each expectation is scored on what the agent did.

    uv run --env-file .env python -m evals.cite.experiment [--repeat N] [--case ID] [--local]

Each case in `data/e2e.jsonl` is a use case: the section the agent gets, and what should
happen (required, acceptable and forbidden claims, the gold pages it should read, a trap
page it must not cite, attributes that should stay unknown). The agent runs with the real
model on the fixture corpus. By default the run is a LangSmith experiment over the
`cite-agent-e2e` dataset, one feedback key per expectation; --local runs the same target
and scorer in-process. Both show a progress bar, print the scored table, write
`.data/evals/<run>/report.json` and exit non-zero when a gate in `gate.toml` fails.
"""

import argparse
import json
import sys
import time
from datetime import datetime
from pathlib import Path

from rich.console import Console
from rich.table import Table
from tqdm import tqdm

from evals.cite.report import corpus_hash, diff, gate, latest_report, load_gate, reviewed
from evals.cite.score import Score, score
from src.cite.graph import graph
from src.cite.models import cite_session
from src.cite.output import write_run
from src.cite.settings import DATA, FIXTURE_WEB

DATASET = "cite-agent-e2e"
EXPERIMENT = "cite-agent-e2e"


def feedback(s: Score) -> list[dict]:
    """One LangSmith feedback entry per expectation; None means the case has none."""
    entries = [
        ("no_fabrication", int(s.fabricated == 0), f"{s.fabricated} fabricated"),
        (
            "required_claims",
            s.found / s.required if s.required else None,
            f"{s.found}/{s.required}",
        ),
        ("no_forbidden", int(s.forbidden == 0), f"{s.forbidden} forbidden"),
        ("trap", None if s.trap is None else int(s.trap == "avoided"), s.trap or ""),
        ("gold_pages_read", s.gold_read, ""),
        ("expected_unknowns", s.expected_unknown, ", ".join(s.unknowns)),
        ("case_passed", int(s.passed), "; ".join(s.problems)),
        ("for_review", len(s.unreviewed), ", ".join(s.unreviewed)),
    ]
    return [
        {"key": key, "score": value, "comment": comment}
        for key, value, comment in entries
        if value is not None
    ]


def record(case: dict, result: dict, source, seconds: float) -> dict:
    """One repeat of one case, in the shape `report.gate` and `report.diff` read."""
    s = score(case, result, source)
    return {
        "status": result["status"],
        "passed": s.passed and result["status"] == "ok",
        "found": s.found,
        "required": s.required,
        "fabricated": s.fabricated,
        "forbidden": s.forbidden,
        "acceptable": len(s.acceptable),
        "for_review": len(s.unreviewed),
        "trap": s.trap,
        "gold_read": s.gold_read,
        "expected_unknown": s.expected_unknown,
        "problems": s.problems,
        "usd": (result.get("cost") or {}).get("usd"),
        "seconds": round(seconds),
    }


def failed(error: Exception, seconds: float) -> dict:
    return {
        "status": "error",
        "passed": False,
        "fabricated": 0,
        "forbidden": 0,
        "problems": [f"{type(error).__name__}: {error}"],
        "seconds": round(seconds),
    }


def invoke(ctx, section: dict, run_name: str) -> dict:
    config = {"recursion_limit": 200, "run_name": run_name}
    return graph.invoke({"section": section}, context=ctx, config=config)["result"]


def run_local(ctx, cases: list[dict], repeat: int, out: Path) -> dict:
    results = {c["id"]: [] for c in cases}
    jobs = [(c, n) for c in cases for n in range(1, repeat + 1)]
    with tqdm(jobs, desc="use cases", unit="run") as bar:
        for case, n in bar:
            bar.set_postfix_str(f"{case['id']} #{n}")
            started = time.time()
            try:
                result = invoke(ctx, case["section"], f"eval:{case['id']}")
            except Exception as e:  # noqa: BLE001 -- one failing case must not hide the others
                results[case["id"]].append(failed(e, time.time() - started))
                continue
            write_run(result, out / f"{case['id']}-{n}")
            results[case["id"]].append(
                record(case, result, ctx.source, time.time() - started)
            )
    return layer(cases, results)


def run_langsmith(
    ctx, cases: list[dict], repeat: int, out: Path
) -> tuple[dict, str | None]:
    from langsmith import Client, evaluate

    from evals.cite.run import load_cases

    client = Client()
    sync_dataset(client, load_cases())  # always every case, so a subset never deletes
    by_id = {c["id"]: c for c in cases}
    examples = [
        e
        for e in client.list_examples(dataset_name=DATASET)
        if (e.metadata or {}).get("case") in by_id
    ]

    def target(inputs: dict) -> dict:
        return invoke(ctx, inputs["section"], "cite-agent")

    def cite_scores(outputs: dict, reference_outputs: dict) -> dict:
        if not outputs or "status" not in outputs:
            return {
                "results": [{"key": "case_passed", "score": 0, "comment": "no result"}]
            }
        return {"results": feedback(score(reference_outputs, outputs, ctx.source))}

    experiment = evaluate(
        target,
        data=examples,
        evaluators=[cite_scores],
        num_repetitions=repeat,
        experiment_prefix=EXPERIMENT,
        metadata={
            **ctx.models,
            "corpus": corpus_hash(FIXTURE_WEB),
            "repeat": repeat,
        },
        max_concurrency=0,
        client=client,
    )
    results = {c["id"]: [] for c in cases}
    for row in experiment:
        case = by_id.get((row["example"].metadata or {}).get("case"))
        if case is None:
            continue
        run = row["run"]
        seconds = (run.end_time - run.start_time).total_seconds() if run.end_time else 0
        if run.error or not run.outputs:
            results[case["id"]].append(
                failed(RuntimeError(run.error or "no output"), seconds)
            )
            continue
        n = len(results[case["id"]]) + 1
        write_run(run.outputs, out / f"{case['id']}-{n}")
        results[case["id"]].append(record(case, run.outputs, ctx.source, seconds))
    return layer(cases, results), experiment.url


def layer(cases: list[dict], results: dict[str, list[dict]]) -> dict:
    labels = {c["id"]: c.get("labeled_by") for c in cases}
    return {
        "cases": {
            case: {
                "reviewed": reviewed(labels[case]),
                "repeats": repeats,
                "pass_rate": sum(r["passed"] for r in repeats) / len(repeats)
                if repeats
                else 0.0,
            }
            for case, repeats in results.items()
        }
    }


def sync_dataset(client, cases: list[dict]) -> None:
    """Keep one LangSmith dataset in step with `e2e.jsonl`, one example per case id.

    LangSmith versions the dataset on every change, so experiments stay comparable.
    """
    if not client.has_dataset(dataset_name=DATASET):
        client.create_dataset(dataset_name=DATASET, description="cite-agent use cases")
    existing = {
        (e.metadata or {}).get("case"): e
        for e in client.list_examples(dataset_name=DATASET)
    }
    new = []
    for case in cases:
        inputs = {"section": case["section"]}
        outputs = {k: v for k, v in case.items() if k != "section"}
        metadata = {"case": case["id"], "labeled_by": case.get("labeled_by")}
        old = existing.pop(case["id"], None)
        if old is None:
            new.append({"inputs": inputs, "outputs": outputs, "metadata": metadata})
        elif (old.inputs, old.outputs, old.metadata) != (inputs, outputs, metadata):
            client.update_example(
                old.id, inputs=inputs, outputs=outputs, metadata=metadata
            )
    if new:
        client.create_examples(dataset_name=DATASET, examples=new)
    for stale in existing.values():
        client.delete_example(stale.id)


def print_e2e(e2e: dict, console: Console | None = None) -> None:
    console = console or Console()
    table = Table(title="use cases", show_lines=False)
    for column in (
        "case", "passed", "fabricated", "required", "forbidden", "trap",
        "gold read", "unknowns", "for review", "$/run", "s/run",
    ):  # fmt: skip
        table.add_column(column, justify="left" if column == "case" else "right")
    for case, data in e2e["cases"].items():
        runs = [r for r in data["repeats"] if r["status"] != "error"]
        errors = len(data["repeats"]) - len(runs)
        passes = sum(r["passed"] for r in data["repeats"])
        style = (
            "green"
            if passes == len(data["repeats"])
            else "red"
            if passes == 0
            else "yellow"
        )
        name = case + ("" if data["reviewed"] else " *")
        table.add_row(
            name,
            f"[{style}]{passes}/{len(data['repeats'])}[/]"
            + (f" ({errors} error)" if errors else ""),
            _total(runs, "fabricated", bad=True),
            _mean([r["found"] / r["required"] for r in runs if r.get("required")]),
            _total(runs, "forbidden", bad=True),
            ", ".join(sorted({r["trap"] for r in runs if r.get("trap")})) or "-",
            _mean([r["gold_read"] for r in runs if r.get("gold_read") is not None]),
            _mean(
                [
                    r["expected_unknown"]
                    for r in runs
                    if r.get("expected_unknown") is not None
                ]
            ),
            str(sum(r["for_review"] for r in runs)),
            _mean([r["usd"] for r in runs if r.get("usd") is not None], money=True),
            _mean([r["seconds"] for r in runs], digits=0),
        )
    console.print(table)
    if any(not d["reviewed"] for d in e2e["cases"].values()):
        console.print(
            "* labels not reviewed by a person: reported, not gated (except fabrication)"
        )
    for case, data in e2e["cases"].items():
        for n, r in enumerate(data["repeats"], 1):
            for problem in r["problems"]:
                console.print(f"  [dim]{case} #{n}:[/] {problem}")


def _total(runs: list[dict], key: str, bad: bool = False) -> str:
    total = sum(r[key] for r in runs)
    return f"[red]{total}[/]" if bad and total else str(total)


def _mean(values: list[float], money: bool = False, digits: int = 2) -> str:
    if not values:
        return "-"
    mean = sum(values) / len(values)
    return f"${mean:.2f}" if money else f"{mean:.{digits}f}"


def main() -> int:
    from evals.cite.run import load_cases

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repeat", type=int, default=1)
    parser.add_argument("--case")
    parser.add_argument(
        "--local", action="store_true", help="run in-process, no LangSmith"
    )
    args = parser.parse_args()
    cases = load_cases(args.case)
    root = DATA / "evals"
    out = root / datetime.now().strftime("%Y%m%d-%H%M%S")
    console = Console()
    url = None
    with cite_session(offline=True) as ctx:
        if args.local:
            e2e = run_local(ctx, cases, args.repeat, out)
        else:
            e2e, url = run_langsmith(ctx, cases, args.repeat, out)
        models = ctx.models
    report = {
        "run": out.name,
        "mode": "recorded documents",
        "corpus": corpus_hash(FIXTURE_WEB),
        "repeat": args.repeat,
        "models": models,
        "experiment": url,
        "layers": {"e2e": e2e},
    }
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(json.dumps(report, indent=2, default=str))
    console.print(
        f"\n[bold]Use-case evals[/] ({models['agent']}, {args.repeat} repeat(s))"
    )
    print_e2e(e2e, console)
    console.print("\n[bold]Compared with the previous run[/]")
    for line in diff(report, latest_report(root, out)):
        console.print(f"  {line}")
    failures = gate(report, load_gate())
    console.print(
        f"\n[bold]Gate:[/] {'[red]FAIL[/]' if failures else '[green]pass[/]'}"
    )
    for failure in failures:
        console.print(f"  {failure}")
    if url:
        console.print(f"\nLangSmith experiment: {url}")
    console.print(f"Report: {out / 'report.json'}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
