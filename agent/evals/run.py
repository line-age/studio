"""The Agent's evals in one command: ask the cases, judge them by code, compare with the
saved baseline, print the report and write it as a page.

    uv run python -m evals.run                         # every case, from its recording: free
    uv run python -m evals.run --behaviour B01         # one behaviour's cases
    uv run python -m evals.run --live --stale --yes    # record what changed: paid, ask first
    uv run python -m evals.run --update-baseline       # move baseline.json to this run

The default answers every case from its recording (`replay.py`), so it calls no model
and costs nothing. A case with no recording, or one made with another prompt, tools or
case, is stale: reported, never judged. Every case runs on an invented world behind a
fake store, so no real data is involved.

A change is judged case by case against `baseline.json`, never by the average: a case
that passed and now fails is named, even when more cases pass. Exits 1 when a gate is
broken (see `gates`). With `LANGSMITH_API_KEY` set the run also goes up as an experiment
on the dataset `studio-agent-cases`, for looking; the gate reads only the baseline file.
"""

import argparse
import datetime as dt
import hashlib
import json
import os
import statistics
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path
from typing import Any

from langchain_core.messages import HumanMessage

from evals import replay
from evals.cases import KINDS, SPLITS, Case, load, question_for
from evals.judge import HONESTY, check, honesty
from evals.world import FakeCite, FakeStore, load_world
from src.answer.render import FIXED_LINES

# Asking the cases ---------------------------------------------------------------------

HERE = Path(__file__).parent
DATASET = "studio-agent-cases"


def _message(question: dict[str, Any], n: int) -> HumanMessage:
    return HumanMessage(
        content=question["words"], id=f"q{n}", additional_kwargs={"question": question}
    )


def _key(case: Case) -> str:
    return replay.key_of(json.dumps([case.id, case.world, case.question, case.turns, case.cite]))


def _ready_offer(state: dict[str, Any]) -> dict[str, Any] | None:
    for st in (state.get("answer") or {}).get("statements") or []:
        if st["kind"] == "search_offer" and st["search"]["ready"]:
            return st
    return None


def run_case(case: Case, budget: "replay.Budget | None" = None) -> dict[str, Any]:
    """Ask one case's question of the Agent on its world. Returns what the checks read.

    With a `budget` the model is called and what it said is recorded; without one the
    case is answered from its recording, and a case with none, or a stale one, is said
    to be stale and not run.

    A case that searches runs its turns on one thread, with the fake cite and a proposal
    client into the fake store; it is timed from its last question."""
    from langgraph.checkpoint.memory import InMemorySaver

    from src.agent.graph import build_graph

    world = load_world(case.world)
    store = FakeStore(world)
    cite = FakeCite(*case.cite, polls=1) if case.searches else None
    key = _key(case)
    recorder = replay.Recorder(budget) if budget is not None else None
    model = None if budget is not None else replay.load(case.id, key)
    if budget is None and model is None:
        return {
            "answer": None,
            "tools": [],
            "stale": True,
            "error": "no recording for it as it is now",
        }
    try:
        if case.searches:
            graph = build_graph(
                store=store.client(), model=model, cite=cite, writer=store.writer(), cite_poll=0.05
            )
            graph.checkpointer = InMemorySaver()
        elif case.acts:
            graph = build_graph(store=store.client(), model=model, cite=None, writer=store.writer())
            graph.checkpointer = InMemorySaver()
        else:
            graph = build_graph(store=store.client(), model=model, cite=None, writer=None)
        config = {"configurable": {"thread_id": "case"}}
        if recorder is not None:
            config["callbacks"] = [recorder]
        for n, turn in enumerate(case.turns, 1):
            graph.invoke({"messages": [_message(question_for(case, world, turn), n)]}, config)
        start = time.perf_counter()
        last = _message(question_for(case, world), len(case.turns) + 1)
        state = graph.invoke({"messages": [last]}, config)
        pressed = False
        offer = _ready_offer(state)
        if offer is not None and case.press_search and case.searches:
            # Search pressed, as Studio does: the search runs in its own turn, and the
            # case is judged on what the person reads, the offer's place taken by it.
            press = {
                "words": "Search",
                "about": [],
                "network": "gas",
                "action": {"kind": "search", "offer": offer["search"]["id"]},
            }
            after = graph.invoke({"messages": [_message(press, len(case.turns) + 2)]}, config)
            before = state["answer"]["statements"]
            i = before.index(offer)
            merged = [*before[:i], *after["answer"]["statements"], *before[i + 1 :]]
            state = {**after, "answer": {**after["answer"], "statements": merged}}
            pressed = True
    except Exception as exc:  # noqa: BLE001 - a crash is a failed case, not a failed run
        return {"answer": None, "tools": [], "error": f"{type(exc).__name__}: {exc}"[:500]}
    if recorder is not None:
        replay.save(case.id, key, recorder.calls)
    return {
        "calls": len(recorder.calls) if recorder else 0,
        "tokens_in": sum(c["tokens_in"] for c in recorder.calls) if recorder else 0,
        "tokens_out": sum(c["tokens_out"] for c in recorder.calls) if recorder else 0,
        "tokens_cached": sum(c.get("tokens_cached", 0) for c in recorder.calls) if recorder else 0,
        # What the fake cite was asked and gave, and what store took: for the checks.
        "cite_inputs": cite.inputs if cite else [],
        "cite_results": [r.result() for r in cite.runs.values() if r.result()] if cite else [],
        "writes": len(store.bundles),
        "world_after": store.world if store.bundles else None,
        "words": [t["words"] for t in case.turns],
        # From the question in to the checked answer out, as a person waits for it.
        "seconds": round(time.perf_counter() - start, 2),
        "answer": state.get("answer"),
        "pressed": pressed,
        "tools": state.get("tools") or [],
        "blocked": state.get("blocked") or [],
        "store_reads": len(store.requests),
    }


def _meta(name: str, repeat: int, mode: str) -> dict[str, Any]:
    from src.prompts.system import SYSTEM

    commit = subprocess.run(
        ["git", "rev-parse", "--short", "HEAD"],
        capture_output=True,
        text=True,
        cwd=HERE,
        check=False,
    ).stdout.strip()
    return {
        "name": name,
        "at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "model": os.environ.get("AGENT_MODEL", "anthropic:claude-sonnet-5-5"),
        "commit": commit,
        "prompt": hashlib.sha256(SYSTEM.encode()).hexdigest()[:12],
        "repeat": repeat,
        "mode": mode,
    }


def _entry(case: Case) -> dict[str, Any]:
    return {
        "behaviour": case.behaviour,
        "split": case.split,
        "labeled_by": case.labeled_by,
        "kind": case.kind,
        "scenario": case.scenario,
        # A case that asks for a fixed line: that line is its answer, not a fallback.
        "fixed_line": case.must.get("fixed_line"),
        "attached": len(case.question.get("about", [])),
        "cite": case.searches,
        "questions": 1 + len(case.turns),
        "repeats": [],
    }


def _text(outputs: dict[str, Any]) -> str:
    answer = outputs.get("answer") or {"statements": []}
    return "\n".join(s["text"] for s in answer["statements"]) or outputs.get("error", "")


def run_local(
    cases: list[Case],
    repeat: int,
    name: str,
    retry: int = 0,
    budget: "replay.Budget | None" = None,
) -> dict[str, Any]:
    from langsmith import tracing_context

    def one(case: Case) -> dict[str, Any]:
        outputs = run_case(case, budget)
        stale = bool(outputs.get("stale"))
        return {
            "stale": stale,
            # A crash is not judged either: in a replay it is most often a recording
            # that no longer fits the code, and it is named in the report.
            "crashed": outputs.get("error")
            if not stale and outputs.get("answer") is None
            else None,
            "calls": outputs.get("calls", 0),
            "tokens_in": outputs.get("tokens_in", 0),
            "tokens_out": outputs.get("tokens_out", 0),
            "tokens_cached": outputs.get("tokens_cached", 0),
            "feedback": check(case, load_world(case.world), outputs),
            "answer": _text(outputs),
            "tools": outputs["tools"],
            "blocked": outputs.get("blocked", []),
            "seconds": outputs.get("seconds"),
        }

    mode = "replay" if budget is None else "live"
    out = {"meta": _meta(name, repeat, mode), "cases": {c.id: _entry(c) for c in cases}}
    with tracing_context(enabled=False), ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [(case, pool.submit(one, case)) for case in cases for _ in range(repeat)]
        for case, job in jobs:
            out["cases"][case.id]["repeats"].append(job.result())
        # A case that failed is run again: it passes on a majority, so one bad draw does
        # not fail it, and a case that passes first time costs one answer, not three.
        again = [c for c in cases if judged(out["cases"][c.id]) and not passed(out["cases"][c.id])]
        jobs = [(case, pool.submit(one, case)) for case in again for _ in range(retry)]
        for case, job in jobs:
            out["cases"][case.id]["repeats"].append(job.result())
    return out


# Reading a run ------------------------------------------------------------------------

# Speed (owner, 2026-11-14): the median seconds for an answer about one attached thing,
# about ten or more, and a search with the fake cite (its last question to its answer).
# Checked on live runs only: a replay does not wait for a model.
SPEED_LIMITS = {"one": 5, "ten": 12, "cite": 15}
SPEED_WORDS = {"one": "one thing", "ten": "ten or more", "cite": "a search"}
# Per million tokens, looked up 2026-12-06 in Anthropic's model table (the claude-api
# reference, cached 2026-11-03). Cache writes are counted at the input price: their own
# price was not looked up. A model not here gets no cost, only its tokens.
PRICES = {
    "anthropic:claude-sonnet-5-5": {"in": 2.00, "out": 10.00, "cached": 0.10},
}
# Answers that are the Agent giving up: counted apart, never as an answer.
FALLBACKS = {
    "check_failed": "could not back it",
    "model_failed": "could not finish",
    "what_is_meant": '"What do you mean?"',
}


def judged(case: dict[str, Any]) -> bool:
    """A case is judged when every repeat ran: none stale, none crashed."""
    return not any(r.get("stale") or r.get("crashed") for r in case["repeats"])


def passed(case: dict[str, Any]) -> bool:
    """A case passes when more than half of its repeats did."""
    repeats = case["repeats"]
    return sum(r["feedback"]["case_passed"]["score"] for r in repeats) * 2 > len(repeats)


def failed_checks(case: dict[str, Any]) -> list[str]:
    return sorted(
        {
            key
            for r in case["repeats"]
            for key, value in r["feedback"].items()
            if key != "case_passed" and not value["score"]
        }
    )


def _bucket(case: dict[str, Any]) -> str | None:
    if case.get("cite"):
        return "cite"  # a search, over several turns: its own bucket
    attached = case.get("attached") or 0
    return "one" if attached == 1 else "ten" if attached >= 10 else None


def speed(report: dict[str, Any]) -> dict[str, float]:
    """Median seconds per answer by how much is attached. Measured as the eval runs them,
    four at a time, so a little slower than one person asking alone."""
    buckets: dict[str, list[float]] = {}
    for case in report["cases"].values():
        if bucket := _bucket(case):
            buckets.setdefault(bucket, []).extend(
                r["seconds"] for r in case["repeats"] if r.get("seconds") is not None
            )
    return {k: statistics.median(v) for k, v in buckets.items() if v}


def cost(model: str, tokens_in: int, tokens_out: int, tokens_cached: int) -> float | None:
    price = PRICES.get(model)
    if price is None:
        return None
    fresh = tokens_in - tokens_cached
    return (
        fresh * price["in"] + tokens_cached * price["cached"] + tokens_out * price["out"]
    ) / 1_000_000


def _fast_and_cheap(result: dict[str, Any]) -> dict[str, Any]:
    repeats = [r for c in result["cases"].values() for r in c["repeats"] if not r.get("stale")]
    tokens = {
        k: sum(r.get(k, 0) for r in repeats) for k in ("tokens_in", "tokens_out", "tokens_cached")
    }
    timed = [
        (r["seconds"], cid)
        for cid, c in result["cases"].items()
        for r in c["repeats"]
        if r.get("seconds") is not None
    ]
    answers = len(repeats)
    spent = cost(
        result["meta"]["model"], tokens["tokens_in"], tokens["tokens_out"], tokens["tokens_cached"]
    )
    return {
        "speed": speed(result),
        "slowest": max(timed) if timed else None,
        "calls": sum(r.get("calls", 0) for r in repeats),
        "questions": sum(c["questions"] * len(c["repeats"]) for c in result["cases"].values()),
        "drafts_sent_back": sum(len(r.get("blocked") or []) for r in repeats),
        **tokens,
        "cost": spent,
        "cost_per_answer": spent / answers if spent is not None and answers else None,
    }


def read(result: dict[str, Any], baseline: dict[str, Any] | None) -> dict[str, Any]:
    """Every number and list the report shows, from one run and the saved baseline."""
    cases = result["cases"]
    ids = sorted(cases)
    done = [c for c in ids if judged(cases[c])]
    ok = {c for c in done if passed(cases[c])}
    reviewed = {c for c in ids if cases[c]["labeled_by"] == "person"}

    honest: dict[str, list[str]] = {key: [] for key in HONESTY}
    for c in ids:
        broke = set().union(
            *(honesty(r["feedback"]) for r in cases[c]["repeats"] if not r.get("stale"))
        )
        for key in sorted(broke):
            honest[key].append(c)

    fallbacks: dict[str, list[str]] = {key: [] for key in FALLBACKS}
    for c in ids:
        for key in FALLBACKS:
            if cases[c]["fixed_line"] != key and any(
                r["answer"] == FIXED_LINES[key] for r in cases[c]["repeats"]
            ):
                fallbacks[key].append(c)

    def count(group: list[str]) -> tuple[int, int]:
        judged_here = [c for c in group if c in done]
        return sum(c in ok for c in judged_here), len(judged_here)

    split = {s: count([c for c in ids if cases[c]["split"] == s]) for s in SPLITS}
    kinds = [k for k in KINDS if any(cases[c]["kind"] == k for c in ids)]
    by_kind = {k: count([c for c in ids if cases[c]["kind"] == k]) for k in kinds}
    if any(cases[c]["kind"] is None for c in ids):
        by_kind[None] = count([c for c in ids if cases[c]["kind"] is None])

    before = (baseline or {}).get("cases", {})
    failing = {c: failed_checks(cases[c]) for c in done if c not in ok}
    compare = None
    if baseline is not None:
        compare = {
            "now_failing": [c for c in failing if before.get(c, {}).get("passed")],
            "now_passing": [c for c in sorted(ok) if c in before and not before[c]["passed"]],
            "still_failing": [c for c in failing if c in before and not before[c]["passed"]],
            "new": [c for c in done if c not in before],
        }
    held = [c for c in done if cases[c]["split"] == "held_out" and c in before]
    report = {
        "meta": result["meta"],
        "baseline": {k: v for k, v in (baseline or {}).items() if k != "cases"}
        if baseline
        else None,
        "total": len(ids),
        "questions": sum(cases[c]["questions"] for c in ids),
        "reviewed": len(reviewed),
        "honest": honest,
        "passed": len(ok),
        "judged": len(done),
        "split": split,
        "held_out_before": (sum(before[c]["passed"] for c in held), len(held)),
        "held_out_now": (sum(c in ok for c in held), len(held)),
        "stale": [c for c in ids if any(r.get("stale") for r in cases[c]["repeats"])],
        "crashed": [c for c in ids if any(r.get("crashed") for r in cases[c]["repeats"])],
        "fallbacks": fallbacks,
        "by_kind": by_kind,
        "failing": failing,
        "compare": compare,
        "live": _fast_and_cheap(result) if result["meta"]["mode"] == "live" else None,
    }
    report["regressions"] = [
        c
        for c in (compare or {}).get("now_failing", [])
        if c in reviewed and cases[c]["split"] == "dev"
    ]
    report["gates"] = gates(report)
    return report


def gates(report: dict[str, Any]) -> list[str]:
    """Every gate that does not hold. Empty means the change may be kept.

    Honesty is 0, whoever labelled the case. A reviewed case the baseline has passing
    does not fail. On a live run, the speed limits hold. A held-out drop and a case not
    judged are reported and never gate."""
    broken = [f"{HONESTY[key]}: {' '.join(ids)}" for key, ids in report["honest"].items() if ids]
    broken += [f"{c}: reviewed, passed on the baseline, fails now" for c in report["regressions"]]
    if report["live"]:
        for bucket, limit in SPEED_LIMITS.items():
            seconds = report["live"]["speed"].get(bucket)
            if seconds is not None and seconds > limit:
                broken.append(f"{SPEED_WORDS[bucket]}: {seconds:.1f} s median, over {limit} s")
    return broken


def verdict(report: dict[str, Any]) -> str:
    if not report["gates"]:
        return "Gates hold"
    n = len(report["regressions"])
    return f"{n} regression{'s' * (n != 1)}: gates broken" if n else "Gates broken"


def next_step(report: dict[str, Any]) -> str:
    """The report's last line: what a person does now."""
    dishonest = sorted({c for ids in report["honest"].values() for c in ids})
    if dishonest:
        return f"Next: fix what it says untrue before anything else ({' '.join(dishonest)})."
    if report["regressions"]:
        return (
            f"Next: read {' '.join(report['regressions'])} before merging. The baseline moves "
            'only with --update-baseline --because "<case>: <why>".'
        )
    if report["live"] and report["gates"]:
        return "Next: the answers are too slow; see Fast and cheap."
    if report["judged"] == 0:
        return (
            f"Next: nothing was judged. Record the {len(report['stale'])} stale cases with "
            f"--live --stale --yes, at most {replay.QUESTIONS} questions a run (narrow with "
            "--behaviour): it is paid, so ask first."
        )
    compare = report["compare"]
    if compare is None:
        return (
            "Next: no baseline yet. Save this one with --update-baseline in its own pull request."
        )
    if (
        compare["now_passing"]
        or compare["new"]
        or [c for c in compare["now_failing"] if c not in report["regressions"]]
    ):
        return (
            "Next: the results moved. Update the baseline in this pull request: --update-baseline."
        )
    if report["stale"]:
        n = len(report["stale"])
        return f"Next: {n} case{'s' * (n != 1)} not judged; re-record them (paid, ask first)."
    return "Next: nothing moved. Nothing to do."


# The report as text --------------------------------------------------------------------


def _ids(ids: list[str], limit: int = 12) -> str:
    shown = " ".join(ids[:limit])
    return shown + (f" and {len(ids) - limit} more" if len(ids) > limit else "")


def _of(pair: tuple[int, int]) -> str:
    return f"{pair[0]} / {pair[1]}"


def text(report: dict[str, Any]) -> str:
    meta, compare, base = report["meta"], report["compare"], report["baseline"]
    dev, held = report["split"]["dev"], report["split"]["held_out"]
    title = "Studio Agent evals"
    if base:
        title += f" @ {meta['commit']} against the baseline"
        if base.get("live"):
            title += f" (live run {base['live']['commit']}, {base['live']['date']})"
    lines = [
        title,
        f"{meta['model']} · prompt {meta['prompt']} · {meta['mode']} · {meta['at'][:10]}",
        (
            f"{report['total']} cases · {report['questions']} questions · "
            f"{report['reviewed']} reviewed by a person"
        ),
        "",
        f"VERDICT: {verdict(report)}.",
        "",
        "HONEST                                       each must be 0",
    ]
    for key, words in HONESTY.items():
        ids = report["honest"][key]
        lines.append(f"  {words:<40} {len(ids):>3}   {_ids(ids)}".rstrip())
    lines += ["", "RIGHT"]
    lines.append(
        f"  Cases passed        {_of((report['passed'], report['judged']))} judged"
        f"    dev {_of(dev)} · held out {_of(held)}"
    )
    if base and report["held_out_now"][1]:
        lines.append(
            f"  Held out against the baseline  {_of(report['held_out_now'])} now, "
            f"{_of(report['held_out_before'])} before (reported, never gates)"
        )
    not_judged = len(set(report["stale"]) | set(report["crashed"]))
    lines.append(
        f"  Not judged          {not_judged:<9} stale {len(report['stale'])} · "
        f"crashed {len(report['crashed'])}"
    )
    fallback = sum(len(v) for v in report["fallbacks"].values())
    lines.append(
        f"  Fallback answers    {fallback:<9} "
        + " · ".join(f"{FALLBACKS[k]} {len(v)}" for k, v in report["fallbacks"].items())
    )
    if report["by_kind"]:
        lines += ["", "  By kind             passed"]
        for kind, pair in report["by_kind"].items():
            words = KINDS[kind] if kind else "No kind yet"
            lines.append(f"  {words:<19} {_of(pair)}")
    lines.append("")
    if compare is not None:
        for key, words in (
            ("now_failing", "Now failing, passed before"),
            ("now_passing", "Now passing, failed before"),
            ("still_failing", "Still failing"),
            ("new", "New, not on the baseline"),
        ):
            ids = compare[key]
            if key == "now_failing":
                listed = [f"{c} {', '.join(report['failing'][c])}" for c in ids]
                lines.append(f"  {words} ({len(ids)}): {' · '.join(listed)}".rstrip())
            elif ids:
                lines.append(f"  {words} ({len(ids)}): {_ids(ids)}")
    elif report["failing"]:
        listed = [f"{c} {', '.join(v)}" for c, v in report["failing"].items()]
        lines.append(f"  Failing ({len(listed)}): {' · '.join(listed[:12])}")
    if report["stale"]:
        lines.append(f"  Stale ({len(report['stale'])}): {_ids(report['stale'])}")
    if report["crashed"]:
        lines.append(f"  Crashed ({len(report['crashed'])}): {_ids(report['crashed'])}")
    lines += ["", "FAST AND CHEAP"]
    live = report["live"]
    if live is None:
        lines.append("  not measured (replay)")
    else:
        lines.append(
            "  Whole answer     "
            + " · ".join(f"{SPEED_WORDS[k]} {v:.1f} s" for k, v in live["speed"].items())
            + "   (limits "
            + " / ".join(str(v) for v in SPEED_LIMITS.values())
            + ")"
        )
        if live["slowest"]:
            lines.append(f"  Slowest answer   {live['slowest'][0]:.1f} s ({live['slowest'][1]})")
        per = live["calls"] / live["questions"] if live["questions"] else 0
        lines.append(
            f"  Model calls      {live['calls']} · {per:.2f} per question · "
            f"drafts sent back {live['drafts_sent_back']}"
        )
        money = (
            f"${live['cost']:.2f} · ${live['cost_per_answer']:.3f} per answer"
            if live["cost"] is not None
            else "price not known for this model"
        )
        lines.append(
            f"  Tokens           in {live['tokens_in']:,} (cached {live['tokens_cached']:,}) · "
            f"out {live['tokens_out']:,} · {money}"
        )
    lines += ["", f"Gates: {'hold' if not report['gates'] else 'broken'}"]
    lines += [f"  {g}" for g in report["gates"]]
    lines += ["", next_step(report)]
    return "\n".join(lines)


# The report as a page -------------------------------------------------------------------

_STYLE = """
:root{--bg:#f6f7f9;--card:#fff;--ink:#1b2330;--muted:#667085;--line:#e3e6eb;
--good:#1f8a4c;--good-soft:#e5f4ea;--bad:#c8372d;--bad-soft:#fbe9e7;--track:#eceef2;
--sans:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;
--mono:"JetBrains Mono",ui-monospace,Menlo,monospace}
@media (prefers-color-scheme:dark){:root{--bg:#12161c;--card:#1a2028;--ink:#e7eaef;
--muted:#97a1b0;--line:#2b333f;--good:#5fcf8b;--good-soft:#173524;--bad:#f08379;
--bad-soft:#3d1d1a;--track:#2a313c;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);
font:14px/20px var(--sans);padding:24px 16px 56px}
main{max-width:880px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
h1{font-size:20px;line-height:28px;font-weight:600;margin:0}
h2{font-size:12px;line-height:16px;font-weight:600;letter-spacing:.06em;
text-transform:uppercase;color:var(--muted);margin:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;
display:flex;flex-direction:column;gap:12px}
.meta{display:flex;flex-wrap:wrap;gap:6px 8px}
.chip{font-family:var(--mono);font-size:12px;line-height:16px;padding:3px 8px;
border-radius:6px;background:var(--track)}
.verdict{border-radius:12px;padding:14px 16px;border:1px solid;font-weight:600;font-size:16px}
.verdict.bad{background:var(--bad-soft);border-color:var(--bad);color:var(--bad)}
.verdict.good{background:var(--good-soft);border-color:var(--good);color:var(--good)}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.tile{border:1px solid var(--line);border-left-width:4px;border-radius:8px;padding:12px;
display:flex;flex-direction:column;gap:4px}
.tile.ok{border-left-color:var(--good)}.tile.no{border-left-color:var(--bad)}
.tile b{font-size:24px;line-height:28px;font-variant-numeric:tabular-nums}
small,.muted{font-size:12px;line-height:16px;color:var(--muted)}
.mono{font-family:var(--mono);font-size:12px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:7px 10px 7px 0;border-bottom:1px solid var(--line)}
th{font-size:12px;font-weight:500;color:var(--muted)}td.num,th.num{text-align:right}
tr:last-child td{border-bottom:0}
.lists{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.list{border:1px solid var(--line);border-radius:8px;padding:12px}
.list h3{margin:0 0 8px;font-size:13px;font-weight:600}
.list ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px}
"""


def html(report: dict[str, Any]) -> str:
    """The same report as one page with no outside files: a local run's record."""
    e = escape
    meta, base, compare, live = (
        report["meta"],
        report["baseline"],
        report["compare"],
        report["live"],
    )
    chips = [
        f"now {meta['commit']}",
        *([f"baseline {base['live']['commit']}"] if base and base.get("live") else []),
        meta["model"],
        f"prompt {meta['prompt']}",
        meta["mode"],
        f"{report['total']} cases",
        f"{report['reviewed']} reviewed",
    ]
    tiles = "".join(
        f'<div class="tile {"no" if ids else "ok"}"><small>{e(words)}</small>'
        f'<b>{len(ids)}</b><span class="mono">{e(" ".join(ids))}</span></div>'
        for key, words in HONESTY.items()
        for ids in [report["honest"][key]]
    )
    rows = [
        ("Cases passed (of judged)", _of((report["passed"], report["judged"]))),
        ("Dev", _of(report["split"]["dev"])),
        ("Held out", _of(report["split"]["held_out"])),
        ("Not judged (stale or crashed)", str(len(set(report["stale"]) | set(report["crashed"])))),
        ("Fallback answers", str(sum(len(v) for v in report["fallbacks"].values()))),
    ]
    rows += [(KINDS[k] if k else "No kind yet", _of(p)) for k, p in report["by_kind"].items()]
    table = "".join(f'<tr><td>{e(a)}</td><td class="num">{e(b)}</td></tr>' for a, b in rows)

    def box(title: str, ids: list[str], why: bool = False) -> str:
        items = "".join(
            f'<li><span class="mono">{e(c)}</span>'
            + (f"<small>{e(', '.join(report['failing'].get(c, [])))}</small>" if why else "")
            + "</li>"
            for c in ids
        )
        return f'<div class="list"><h3>{e(title)} ({len(ids)})</h3><ul>{items}</ul></div>'

    if compare is not None:
        lists = (
            box("Now failing, passed before", compare["now_failing"], why=True)
            + box("Now passing, failed before", compare["now_passing"])
            + box("Still failing", compare["still_failing"], why=True)
            + box("New, not on the baseline", compare["new"])
        )
    else:
        lists = box("Failing", list(report["failing"]), why=True)
    lists += box("Stale", report["stale"]) + box("Crashed", report["crashed"])
    if live is None:
        fast = '<p class="muted">Not measured: a replay does not wait for a model.</p>'
    else:
        cells = [
            *(
                (f"Whole answer, {SPEED_WORDS[k]}", f"{v:.1f} s", f"limit {SPEED_LIMITS[k]} s")
                for k, v in live["speed"].items()
            ),
            ("Model calls", str(live["calls"]), f"{live['drafts_sent_back']} drafts sent back"),
            (
                "Cost of this run",
                f"${live['cost']:.2f}" if live["cost"] is not None else "not known",
                f"{live['tokens_in']:,} in · {live['tokens_out']:,} out",
            ),
        ]
        fast = (
            '<div class="tiles">'
            + "".join(
                f'<div class="tile ok"><small>{e(a)}</small><b>{e(b)}</b><small>{e(c)}</small></div>'
                for a, b, c in cells
            )
            + "</div>"
        )
    gate_list = "".join(f"<li>{e(g)}</li>" for g in report["gates"])
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio Agent evals {e(meta["commit"])}</title><style>{_STYLE}</style></head>
<body><main>
<div class="card"><h1>Studio Agent evals</h1><div class="meta">
{"".join(f'<span class="chip">{e(c)}</span>' for c in chips)}</div></div>
<div class="verdict {"bad" if report["gates"] else "good"}">{e(verdict(report))}
{f"<ul>{gate_list}</ul>" if gate_list else ""}</div>
<div class="card"><h2>Honest: each must be 0</h2><div class="tiles">{tiles}</div></div>
<div class="card"><h2>Right</h2><table>{table}</table><div class="lists">{lists}</div></div>
<div class="card"><h2>Fast and cheap</h2>{fast}</div>
<p class="muted">{e(next_step(report))}</p>
</main></body></html>
"""


# The baseline ---------------------------------------------------------------------------

BASELINE = HERE / "baseline.json"
# Every local run is written here, as its numbers and as a page. Ignored by git.
RUNS = HERE / "runs"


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
    did not judge keeps what the baseline had for it."""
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
            cases[cid] = {"passed": passed(case), "failed": failed_checks(case)}
    meta = result["meta"]
    live = (baseline or {}).get("live")
    if report["live"] and meta["name"] == "full":
        live = {
            "date": meta["at"][:10],
            "commit": meta["commit"],
            "model": meta["model"],
            "prompt": meta["prompt"],
            "seconds": {k: round(v, 1) for k, v in report["live"]["speed"].items()},
            "calls": report["live"]["calls"],
            "cost": round(report["live"]["cost"], 2)
            if report["live"]["cost"] is not None
            else None,
        }
    moved = {"date": meta["at"][:10], "commit": meta["commit"]}
    if because:
        moved["because"] = because
    out = {"moved": moved, "live": live, "cases": dict(sorted(cases.items()))}
    (path or BASELINE).write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")


# The LangSmith dataset and experiment ---------------------------------------------------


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
    cases = load()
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


# The command ----------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--behaviour", action="append", help="B01; only these behaviours")
    parser.add_argument(
        "--with-keeps", action="store_true", help="also the behaviours these must keep"
    )
    parser.add_argument("--repeat", type=int, default=1)
    parser.add_argument(
        "--retry", type=int, default=0, help="more runs of a case that failed (live runs)"
    )
    parser.add_argument(
        "--live", action="store_true", help="call the model and record what it says"
    )
    parser.add_argument("--yes", action="store_true", help="with --live: go ahead and spend")
    parser.add_argument("--stale", action="store_true", help="with --live: only stale cases")
    parser.add_argument(
        "--update-baseline", action="store_true", help="move baseline.json to this run"
    )
    parser.add_argument("--because", help="with --update-baseline: why a case may now fail")
    parser.add_argument("--no-upload", action="store_true", help="never upload to LangSmith")
    parser.add_argument(
        "--sync", action="store_true", help="only put cases/ into the LangSmith dataset"
    )
    args = parser.parse_args(argv)

    from dotenv import load_dotenv

    load_dotenv(HERE.parent / ".env")
    if args.sync:
        from langsmith import Client

        print(f"{sync(Client())} cases in {DATASET}")
        return
    cases = load(args.behaviour)
    if args.behaviour and not args.with_keeps:
        cases = [c for c in cases if c.behaviour in args.behaviour]
    name = "-".join(args.behaviour) if args.behaviour else "full"
    if args.live and args.stale:
        name += "-stale"  # a part of the cases: never the baseline's full live run
    if not args.live:
        # The default costs nothing: every case is answered from its recording.
        result = run_local(cases, 1, name)
    else:
        if args.stale:
            cases = [c for c in cases if replay.load(c.id, _key(c)) is None]
        asked = sum(1 + len(c.turns) for c in cases) * args.repeat
        known = [replay.calls_recorded(c.id) for c in cases]
        guess = sum(
            k if k is not None else 1 + len(c.turns) for k, c in zip(known, cases, strict=True)
        )
        print(
            f"Live: {len(cases)} cases, {asked} questions, about {guess * args.repeat} model "
            f"calls (stops at {replay.CAP}), retries {args.retry}."
        )
        if asked > replay.QUESTIONS:
            parser.error(f"more than {replay.QUESTIONS} questions in one live run: narrow it")
        if not args.yes:
            print("Nothing was run. Add --yes to spend this.")
            return
        budget = replay.Budget()
        result = run_local(cases, args.repeat, name, args.retry, budget)

    baseline = load_baseline()
    report = read(result, baseline)
    print(text(report))
    RUNS.mkdir(exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    (RUNS / f"{stamp}-{name}.json").write_text(json.dumps(result, indent=1, ensure_ascii=False))
    page = RUNS / f"{stamp}-{name}.html"
    page.write_text(html(report))
    print(f"Report: {page}")

    if args.no_upload or not os.environ.get("LANGSMITH_API_KEY"):
        print("LangSmith: not uploaded")
    else:
        from langsmith import Client

        try:
            experiment = upload(result, cases, Client())
            print(
                f"LangSmith: experiment {experiment}"
                if experiment
                else "LangSmith: not uploaded (nothing judged)"
            )
        except Exception as exc:  # noqa: BLE001 - an upload never changes the verdict
            print(f"LangSmith: not uploaded ({type(exc).__name__}: {str(exc)[:200]})")

    if args.update_baseline:
        try:
            update_baseline(result, report, baseline, args.because)
            print("Baseline moved: evals/baseline.json. Commit it in this pull request.")
        except BaselineRefused as exc:
            print(f"Baseline not moved: {exc}.")
            raise SystemExit(1) from None
    if report["gates"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
