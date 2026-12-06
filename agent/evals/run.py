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
        "asked": case.question["words"],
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


# Each check in plain words, for a person reading why a case failed.
CHECK_WORDS = {
    "valid": "The answer could not be read",
    "no_ungrounded": "Said something store does not back",
    "required": "Left out what it must say",
    "forbidden": "Said what it must not",
    "unknown_kept": "Did not say that store has no value",
    "tools_ok": "Used the wrong tools",
    "fixed_line": "Did not give its fixed line",
    "search": "Searched wrongly",
}


def why_failed(case: dict[str, Any]) -> list[str]:
    """What went wrong in the first failing repeat, check by check, in plain words."""
    for r in case["repeats"]:
        bad = [
            (key, value.get("comment", ""))
            for key, value in r["feedback"].items()
            if key != "case_passed" and not value["score"]
        ]
        if bad:
            return [f"{CHECK_WORDS.get(k, k)}: {c}" if c else CHECK_WORDS.get(k, k) for k, c in bad]
    return []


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
        "why": {c: why_failed(cases[c]) for c in failing},
        "asked": {c: cases[c].get("asked", "") for c in ids},
        "answers": {
            c: next((r["answer"] for r in cases[c]["repeats"] if r.get("answer")), "") for c in ids
        },
        "compare": compare,
        "before": {c: v["passed"] for c, v in before.items()},
        "status": {c: "pass" if c in ok else "fail" if c in done else "not checked" for c in ids},
        "kinds": {c: cases[c]["kind"] for c in ids},
        "behaviours": {c: cases[c]["behaviour"] for c in ids},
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
    """One answer to "can this merge?", first in the report."""
    if report["gates"]:
        n = len(report["regressions"])
        lead = f"{n} regression{'s' * (n != 1)}" if n else "a gate is broken"
        return f"Do not merge: {lead}"
    if report["judged"] == 0:
        return "Not checked: no case was judged"
    worse = (report["compare"] or {}).get("now_failing", [])
    if worse:
        n = len(worse)
        return f"Safe to merge, but {n} case{'s' * (n != 1)} got worse"
    return "Safe to merge: every gate holds"


def summary(report: dict[str, Any]) -> str:
    """The verdict in one sentence a developer new to these evals can follow."""
    total, judged = report["total"], report["judged"]
    if report["gates"]:
        return "Blocked by: " + "; ".join(report["gates"]) + "."
    if judged == 0:
        return (
            f"None of the {total} cases has a recording that fits this code, so nothing "
            "was compared. The gates hold only because nothing was checked."
        )
    said = (
        f"{report['passed']} of the {judged} cases judged passed, nothing untrue was said, "
        "and no reviewed case that passed before fails now."
    )
    worse = (report["compare"] or {}).get("now_failing", [])
    if worse:
        said += (
            f" But {' '.join(worse)} passed before and fail{'s' * (len(worse) == 1)} now: "
            f"{'it is' if len(worse) == 1 else 'they are'} not reviewed by a person, so "
            "it does not block. Read it below."
        )
    return said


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
        return "Next: the answers are too slow; see the median answer rows."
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
    if compare["now_failing"]:
        return (
            f"Next: read {' '.join(compare['now_failing'])} below. If the change is right, "
            'move the baseline with --update-baseline --because "<case>: <why>".'
        )
    if compare["now_passing"] or compare["new"]:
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


# How a case moved from the baseline to this run, worst first.
MOVES = (
    ("worse", "Got worse"),
    ("new_fail", "New, fails"),
    ("still", "Still fails"),
    ("better", "Got better"),
    ("unchecked", "Not checked"),
    ("new_pass", "New, passes"),
    ("same", "Still passes"),
)


def move(report: dict[str, Any], c: str) -> str:
    now, before = report["status"][c], report["before"].get(c)
    if now == "not checked":
        return "unchecked"
    if before is None:
        return "new_fail" if now == "fail" else "new_pass"
    if before and now == "fail":
        return "worse"
    if not before and now == "pass":
        return "better"
    return "still" if now == "fail" else "same"


def case_rows(report: dict[str, Any]) -> list[dict[str, Any]]:
    order = {key: i for i, (key, _) in enumerate(MOVES)}
    rows = [
        {
            "id": c,
            "move": move(report, c),
            "before": {True: "pass", False: "fail", None: "none"}[report["before"].get(c)],
            "now": report["status"][c],
            "asked": report["asked"].get(c, ""),
            "why": report["why"].get(c, []),
            "answer": report["answers"].get(c, ""),
            "kind": report["kinds"].get(c),
        }
        for c in report["status"]
    ]
    return sorted(rows, key=lambda r: (order[r["move"]], r["id"]))


def scorecard(report: dict[str, Any]) -> list[tuple[str, str, str, str]]:
    """(measure, baseline, this run, note) rows: the two side by side."""
    base, live = report["baseline"], report["live"]
    before = report["before"]
    base_live = (base or {}).get("live") or {}
    none = "none yet"
    rows = [
        (
            "Cases passed",
            _of((sum(before.values()), len(before))) if base else none,
            _of((report["passed"], report["judged"])),
            "of the cases judged",
        ),
        (
            "Untrue statements",
            "0" if base else none,
            str(len({c for ids in report["honest"].values() for c in ids})),
            "must be 0",
        ),
        (
            "Not checked",
            "",
            str(len(set(report["stale"]) | set(report["crashed"]))),
            "no recording fits this code",
        ),
        (
            "Fallback answers",
            "",
            str(sum(len(v) for v in report["fallbacks"].values())),
            "could not back it, could not finish, asked back",
        ),
    ]
    rows += [
        (f"Kind: {KINDS[k]}", "", _of(pair), "passed of judged")
        for k, pair in report["by_kind"].items()
        if k is not None
    ]
    for k, limit in SPEED_LIMITS.items():
        now = live["speed"].get(k) if live else None
        was = base_live.get("seconds", {}).get(k)
        if now is None and was is None:
            continue
        rows.append(
            (
                f"Median answer, {SPEED_WORDS[k]}",
                f"{was:.1f} s" if was is not None else none,
                f"{now:.1f} s" if now is not None else "not measured",
                f"limit {limit} s",
            )
        )
    if live or base_live:
        cost = live["cost"] if live else None
        rows.append(
            (
                "Cost",
                f"${base_live['cost']:.2f}" if base_live.get("cost") is not None else none,
                f"${cost:.2f}" if cost is not None else "not measured",
                f"{live['calls']} model calls" if live else "",
            )
        )
    return rows


def _sides(report: dict[str, Any]) -> tuple[str, str]:
    """What the baseline is and what this run is, each in one line."""
    meta, base = report["meta"], report["baseline"]
    if base:
        moved = base.get("moved") or {}
        was = f"saved {moved.get('date', '?')} at {moved.get('commit', '?')}"
        if base.get("live"):
            was += f"; timed by the live run of {base['live']['date']}"
    else:
        was = "none yet: nothing to compare with"
    how = "answers from recordings, free" if meta["mode"] == "replay" else "real model, paid"
    now = f"{meta['at'][:10]} at {meta['commit']}, {how}, {report['total']} cases"
    return was, now


def text(report: dict[str, Any]) -> str:
    was, now = _sides(report)
    lines = [
        "Studio Agent evals",
        f"VERDICT: {verdict(report)}.",
        summary(report),
        "",
        f"  Baseline   {was}",
        f"  This run   {now}",
        "",
        f"  {'':<30}{'BASELINE':<16}{'THIS RUN':<16}",
    ]
    for name, b, n, note in scorecard(report):
        lines.append(f"  {name:<30}{b:<16}{n:<16}{note}".rstrip())
    rows = [r for r in case_rows(report) if r["move"] != "same"]
    if rows:
        lines += ["", f"  {'CASE':<10}{'BASELINE':<10}{'THIS RUN':<12}{'':<14}ASKED"]
        for r in rows:
            label = dict(MOVES)[r["move"]]
            lines.append(f"  {r['id']:<10}{r['before']:<10}{r['now']:<12}{label:<14}{r['asked']}")
            lines += [f"  {'':<46}- {w}" for w in r["why"]]
    passing = [r["id"] for r in case_rows(report) if r["move"] == "same"]
    if passing:
        lines.append(f"  Still passes ({len(passing)}): {_ids(passing)}")
    lines += ["", next_step(report)]
    return "\n".join(lines)


# The report as a page -------------------------------------------------------------------

_STYLE = """
:root{--bg:#fff;--ink:#16202c;--muted:#5d6b7c;--line:#dfe3e8;--head:#f3f5f7;
--good:#1a7f45;--good-soft:#e3f3e9;--bad:#b42318;--bad-soft:#fdeceb;--warn:#9a5b00;
--warn-soft:#fdf2dc;--track:#e7e7e7;--accent:#257de0;--s-worse:#dc3c3d;
--s-fail:#f18a59;--s-better:#257de0;--s-pass:#0aac23;--s-none:#c9ced5;--s-fail-ink:#0b0b0b;--s-none-ink:#0b0b0b;--sans:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;
--mono:"JetBrains Mono",ui-monospace,Menlo,monospace}
@media (prefers-color-scheme:dark){:root{--bg:#191919;--ink:#efefef;--muted:#9c9c9c;
--line:#303030;--head:#232323;--good:#5fcf8b;--good-soft:#173524;--bad:#f07070;
--bad-soft:#3d1d1a;--warn:#f0b65a;--warn-soft:#3a2a12;--track:#303030;--accent:#338ced;
--s-fail:#d28e05;--s-better:#338ced;--s-none:#4a4f56;--s-none-ink:#fff;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/20px var(--sans)}
main{max-width:1000px;margin:0 auto;padding:32px 20px 64px;display:flex;
flex-direction:column;gap:24px}
h1{font-size:22px;line-height:28px;margin:0;font-weight:600}
h2{font-size:15px;line-height:20px;margin:0 0 8px;font-weight:600}
p{margin:0}
.verdict{display:flex;gap:16px;align-items:flex-start;padding:16px 20px;border-radius:8px;
border-left:6px solid}
.verdict b{font-size:20px;line-height:26px;display:block;margin-bottom:4px}
.verdict.bad{background:var(--bad-soft);border-color:var(--bad)}
.verdict.bad b{color:var(--bad)}
.verdict.good{background:var(--good-soft);border-color:var(--good)}
.verdict.good b{color:var(--good)}
.verdict.none{background:var(--warn-soft);border-color:var(--warn)}
.verdict.none b{color:var(--warn)}
.verdict ul{margin:8px 0 0;padding-left:18px}
.sides{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.side{border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.side small{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;
color:var(--muted);font-weight:600;margin-bottom:2px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th{background:var(--head);font-size:12px;font-weight:600;color:var(--muted);text-align:left;
padding:8px 12px;border-bottom:1px solid var(--line)}
td{padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}
td.n,th.n{text-align:right;white-space:nowrap}
td.mono,td.change{white-space:nowrap}
td.note{color:var(--muted);font-size:12px}
.bad-cell{color:var(--bad);font-weight:600}
.pill{display:inline-block;font-size:12px;line-height:18px;padding:0 8px;border-radius:999px;
font-weight:500;white-space:nowrap}
.pass{background:var(--good-soft);color:var(--good)}
.fail{background:var(--bad-soft);color:var(--bad)}
.none,.not{background:var(--head);color:var(--muted)}
tr.worse td:first-child,tr.new_fail td:first-child{box-shadow:inset 4px 0 var(--bad)}
tr.better td:first-child{box-shadow:inset 4px 0 var(--good)}
.mono{font-family:var(--mono);font-size:12px}
.why{margin:6px 0 0;padding-left:16px;color:var(--bad);font-size:13px}
details summary{cursor:pointer;color:var(--muted);font-size:12px;margin-top:4px}
pre{white-space:pre-wrap;margin:6px 0 0;font:12px/18px var(--mono);background:var(--head);
padding:8px;border-radius:6px}
.next{font-size:13px;color:var(--muted)}
code{font-family:var(--mono);font-size:12px;background:var(--head);padding:1px 5px;
border-radius:4px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.kpi{border:1px solid var(--line);border-radius:8px;padding:12px 14px;display:flex;
flex-direction:column;gap:2px}
.kpi small{font-size:12px;color:var(--muted)}
.kpi b{font-size:28px;line-height:34px;font-weight:600}
.kpi .d{font-size:12px;color:var(--muted)}.kpi .up{color:var(--good)}.kpi .down{color:var(--bad)}
.kpi.alarm{border-color:var(--bad)}.kpi.alarm b{color:var(--bad)}
.seg{display:flex;gap:2px;height:28px}
.seg div{border-radius:4px;color:#fff;font-size:12px;font-weight:600;line-height:28px;
padding-left:8px;overflow:hidden;white-space:nowrap;min-width:2px}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--muted);
margin-top:8px}
.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;
vertical-align:-1px}
.bars{display:grid;grid-template-columns:max-content 1fr max-content;gap:8px 12px;
align-items:center;font-size:13px}
.track{position:relative;height:12px;background:var(--track);border-radius:4px}
.fill{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:var(--accent)}
.fill.over{background:var(--bad)}
.tick{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink);
border-radius:1px}
.tick.limit{background:var(--bad)}
.viz{display:grid;grid-template-columns:1fr 1fr;gap:24px}
@media (max-width:700px){.sides,.viz{grid-template-columns:1fr}}
"""


def _pct(pair: tuple[int, int]) -> float | None:
    return 100 * pair[0] / pair[1] if pair[1] else None


def _kpis(report: dict[str, Any]) -> str:
    """The headline numbers, each with how it moved from the baseline."""
    e = escape
    base, live = report["baseline"], report["live"]
    base_live = (base or {}).get("live") or {}
    before = report["before"]
    now_rate = _pct((report["passed"], report["judged"]))
    was_rate = _pct((sum(before.values()), len(before))) if base else None
    untrue = len({c for ids in report["honest"].values() for c in ids})

    def delta(now, was, unit, up_is_good=True, digits=0):
        if now is None or was is None:
            return "<span class='d'>no baseline</span>" if base is None else ""
        diff = now - was
        if abs(diff) < 10**-digits / 2:
            return "<span class='d'>same as baseline</span>"
        good = (diff > 0) == up_is_good
        arrow = "▲" if diff > 0 else "▼"
        return (
            f"<span class='d {'up' if good else 'down'}'>{arrow} {abs(diff):.{digits}f}{unit} "
            "vs baseline</span>"
        )

    one = live["speed"].get("one") if live else None
    tiles = [
        (
            "Cases passed",
            f"{now_rate:.0f}%" if now_rate is not None else "–",
            f"{report['passed']} of {report['judged']} judged",
            delta(now_rate, was_rate, " pts"),
            False,
        ),
        ("Untrue statements", str(untrue), "must be 0", "", untrue > 0),
        (
            "Median answer",
            f"{one:.1f} s" if one is not None else "–",
            f"one section · limit {SPEED_LIMITS['one']} s" if one is not None else "live runs only",
            delta(one, base_live.get("seconds", {}).get("one"), " s", False, 1),
            one is not None and one > SPEED_LIMITS["one"],
        ),
        (
            "Cost per answer",
            f"${live['cost_per_answer']:.3f}" if live and live["cost_per_answer"] else "–",
            f"${live['cost']:.2f} this run"
            if live and live["cost"] is not None
            else "live runs only",
            "",
            False,
        ),
        (
            "Model calls per question",
            f"{live['calls'] / live['questions']:.1f}" if live and live["questions"] else "–",
            f"{live['drafts_sent_back']} drafts sent back" if live else "live runs only",
            "",
            False,
        ),
    ]
    return "".join(
        f"<div class='kpi{' alarm' if alarm else ''}'><small>{e(label)}</small><b>{e(value)}</b>"
        f"<span class='d'>{e(sub)}</span>{d}</div>"
        for label, value, sub, d, alarm in tiles
    )


# The case outcomes as one bar: (key, words, colour variable, moves it counts).
OUTCOMES = (
    ("worse", "Got worse", "--s-worse", {"worse"}),
    ("fails", "Fails", "--s-fail", {"new_fail", "still"}),
    ("better", "Got better", "--s-better", {"better"}),
    ("passes", "Passes", "--s-pass", {"new_pass", "same"}),
    ("unchecked", "Not checked", "--s-none", {"unchecked"}),
)


def _outcomes(report: dict[str, Any]) -> str:
    e = escape
    rows = case_rows(report)
    total = len(rows) or 1
    parts = [
        (words, var, [r["id"] for r in rows if r["move"] in moves])
        for _, words, var, moves in OUTCOMES
    ]
    blocks = "".join(
        f"<div style='flex:{len(ids)};background:var({var})"
        f"{';color:var(' + var + '-ink)' if var in ('--s-fail', '--s-none') else ''}' "
        f"title='{e(words)}: {len(ids)} ({100 * len(ids) / total:.0f}%) {e(' '.join(ids))}'>"
        f"{len(ids) if len(ids) / total >= 0.06 else ''}</div>"
        for words, var, ids in parts
        if ids
    )
    legend = "".join(
        f"<span><i style='background:var({var})'></i>{e(words)} {len(ids)}</span>"
        for words, var, ids in parts
        if ids
    )
    return f"<div class='seg' role='img' aria-label='Case outcomes'>{blocks}</div>" + (
        f"<div class='legend'>{legend}</div>"
    )


def _by_behaviour(report: dict[str, Any]) -> str:
    """Pass rate per behaviour, with the baseline's rate as a tick."""
    e = escape
    groups: dict[str, list[str]] = {}
    for c, b in sorted(report["behaviours"].items()):
        groups.setdefault(b, []).append(c)
    out = []
    for b, ids in groups.items():
        judged_ids = [c for c in ids if report["status"][c] != "not checked"]
        if not judged_ids:
            continue
        ok = sum(report["status"][c] == "pass" for c in judged_ids)
        rate = 100 * ok / len(judged_ids)
        was = [report["before"][c] for c in ids if c in report["before"]]
        tick = (
            f"<span class='tick' style='left:calc({100 * sum(was) / len(was):.0f}% - 1px)' "
            f"title='Baseline {sum(was)} of {len(was)}'></span>"
            if was
            else ""
        )
        out.append(
            f"<span class='mono'>{e(b)}</span><div class='track' "
            f"title='{e(b)}: {ok} of {len(judged_ids)} passed'>"
            f"<div class='fill' style='width:{rate:.0f}%'></div>{tick}</div>"
            f"<span class='mono'>{ok} / {len(judged_ids)}</span>"
        )
    if not out:
        return "<p class='next'>Nothing judged.</p>"
    return f"<div class='bars'>{''.join(out)}</div>"


def _speed_bars(report: dict[str, Any]) -> str:
    """Median answer time against its limit; the baseline's as a tick."""
    live = report["live"]
    if live is None:
        return "<p class='next'>Not measured: a replay does not wait for a model.</p>"
    base_live = ((report["baseline"] or {}).get("live") or {}).get("seconds", {})
    out = []
    for k, v in live["speed"].items():
        limit = SPEED_LIMITS[k]
        top = max(v, limit, base_live.get(k) or 0) * 1.1
        was = base_live.get(k)
        tick = (
            f"<span class='tick' style='left:{100 * was / top:.0f}%' "
            f"title='Baseline {was:.1f} s'></span>"
            if was is not None
            else ""
        )
        out.append(
            f"<span>{escape(SPEED_WORDS[k])}</span><div class='track'>"
            f"<div class='fill{' over' if v > limit else ''}' style='width:{100 * v / top:.0f}%'>"
            f"</div><span class='tick limit' style='left:{100 * limit / top:.0f}%' "
            f"title='Limit {limit} s'></span>{tick}</div>"
            f"<span class='mono'>{v:.1f} s / {limit} s</span>"
        )
    return (
        f"<div class='bars'>{''.join(out)}</div><div class='legend'>"
        "<span><i style='background:var(--bad)'></i>Limit</span>"
        "<span><i style='background:var(--ink)'></i>Baseline</span></div>"
    )


def _pill(word: str) -> str:
    cls = {"pass": "pass", "fail": "fail", "none": "none"}.get(word, "not")
    return f'<span class="pill {cls}">{escape(word)}</span>'


def html(report: dict[str, Any]) -> str:
    """The same report as one page with no outside files: a local run's record."""
    e = escape
    worse = (report["compare"] or {}).get("now_failing", [])
    state = "bad" if report["gates"] else "none" if report["judged"] == 0 or worse else "good"
    was, now = _sides(report)

    score = "".join(
        f"<tr><td>{e(name)}</td><td class='n'>{e(b)}</td>"
        f"<td class='n{' bad-cell' if name == 'Untrue statements' and n != '0' else ''}'>"
        f"{e(n)}</td><td class='note'>{e(note)}</td></tr>"
        for name, b, n, note in scorecard(report)
    )

    def row(r: dict[str, Any]) -> str:
        why = "".join(f"<li>{e(w)}</li>" for w in r["why"])
        detail = (f"<ul class='why'>{why}</ul>" if why else "") + (
            f"<details><summary>The answer</summary><pre>{e(r['answer'])}</pre></details>"
            if r["answer"] and r["now"] == "fail"
            else ""
        )
        return (
            f"<tr class='{r['move']}'><td class='mono'>{e(r['id'])}</td>"
            f"<td>{e(r['asked'])}{detail}</td>"
            f"<td>{_pill(r['before'])}</td><td>{_pill(r['now'])}</td>"
            f"<td class='change'>{e(dict(MOVES)[r['move']])}</td></tr>"
        )

    cases = "".join(row(r) for r in case_rows(report))
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio Agent evals {e(report["meta"]["commit"])}</title><style>{_STYLE}</style></head>
<body><main>
<h1>Studio Agent evals</h1>
<div class="verdict {state}"><div><b>{e(verdict(report))}</b><p>{e(summary(report))}</p>
</div></div>
<div class="sides">
<div class="side"><small>Baseline: what passed last time</small>{e(was)}</div>
<div class="side"><small>This run</small>{e(now)}</div></div>
<section><h2>The numbers</h2><div class="kpis">{_kpis(report)}</div></section>
<section><h2>What happened to each case</h2>{_outcomes(report)}</section>
<div class="viz">
<section><h2>Passed, by behaviour</h2>{_by_behaviour(report)}
<div class="legend"><span><i style="background:var(--accent)"></i>This run</span>
<span><i style="background:var(--ink)"></i>Baseline</span></div></section>
<section><h2>Median answer time</h2>{_speed_bars(report)}</section>
</div>
<section><h2>Baseline against this run</h2>
<table><tr><th></th><th class="n">Baseline</th><th class="n">This run</th><th></th></tr>
{score}</table></section>
<section><h2>Every case</h2>
<table><tr><th>Case</th><th>Asked</th><th>Baseline</th><th>This run</th><th>Change</th></tr>
{cases}</table></section>
<p class="next">{e(next_step(report))}</p>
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
