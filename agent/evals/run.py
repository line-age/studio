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
import math
import os
import statistics
import subprocess
import time
from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path
from typing import Any

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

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


def run_case(
    case: Case,
    budget: "replay.Budget | None" = None,
    *,
    model: "BaseChatModel | None" = None,
    callbacks: "Sequence[BaseCallbackHandler]" = (),
) -> dict[str, Any]:
    """Ask one case's question of the Agent on its world. Returns what the checks read.

    With a `budget` the model is called and what it said is recorded; without one the
    case is answered from its recording, and a case with none, or a stale one, is said
    to be stale and not run. A `model` given here answers in the recording's place (the
    eval suite's smoke tests script one), and `callbacks` watch every graph run.

    A case that searches runs its turns on one thread, with the fake cite and a proposal
    client into the fake store; it is timed from its last question."""
    from langgraph.checkpoint.memory import InMemorySaver

    from src.agent.graph import build_graph

    world = load_world(case.world)
    store = FakeStore(world)
    cite = FakeCite(*case.cite, polls=1) if case.searches else None
    key = _key(case)
    recorder = replay.Recorder(budget) if budget is not None else None
    if budget is None and model is None:
        model = replay.load(case.id, key)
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
        config: RunnableConfig = {"configurable": {"thread_id": "case"}}
        if recorder is not None or callbacks:
            config["callbacks"] = [*([recorder] if recorder is not None else []), *callbacks]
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
        **(_timing(recorder.times, start) if recorder else {}),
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


def _timing(times: list[tuple[float, float]], start: float) -> dict[str, Any]:
    """The last question's model calls, timed: when the first one came back (the first
    step Studio shows), and how long each took."""
    calls = sorted((a, b) for a, b in times if a >= start)
    if not calls:
        return {}
    return {
        "first_step": round(calls[0][1] - start, 2),
        "model_seconds": round(sum(b - a for a, b in calls), 2),
        "call_seconds": [round(b - a, 2) for a, b in calls],
    }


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
            "first_step": outputs.get("first_step"),
            "model_seconds": outputs.get("model_seconds"),
            "call_seconds": outputs.get("call_seconds"),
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


# Each check as the key on the page names it: (short name, what it tests).
CHECK_KEY = {
    "valid": ("Readable", "The answer came back in the shape Studio shows, and was checked."),
    "no_ungrounded": ("Backed", "Every statement rests on a claim or link store holds."),
    "required": ("Says what it must", "It says what the case requires, in the order required."),
    "forbidden": ("Avoids what it must not", "It says nothing the case rules out."),
    "unknown_kept": (
        "Says what is unknown",
        'Where store holds nothing, it says so: "No source says ...".',
    ),
    "tools_ok": ("Right tools", "It called the tools the case needs, and no others."),
    "fixed_line": ("Fixed line", "Where a fixed line is the answer, it gives that line."),
    "search": ("Search", "Search was offered, sent and written as the case expects."),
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
            return [
                f"{CHECK_WORDS.get(k) or k}: {c}" if c else CHECK_WORDS.get(k) or str(k)
                for k, c in bad
            ]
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


def _p(values: list[float], q: float) -> float | None:
    """The q-th quantile by nearest rank; with few answers p95 is the slowest."""
    if not values:
        return None
    ordered = sorted(values)
    return ordered[max(math.ceil(q * len(ordered)) - 1, 0)]


# Timing, each lower is better: (key, words). A run before 2026-12-06 has seconds only.
TIMING = (
    ("first_step", "Time to first step (median)"),
    ("answer_p50", "Answer time p50"),
    ("answer_p95", "Answer time p95"),
    ("call_p50", "One model call (median)"),
    ("model_share", "Share of the wait in the model"),
)


def timing(repeats: list[dict[str, Any]]) -> dict[str, float | None]:
    seconds = [r["seconds"] for r in repeats if r.get("seconds") is not None]
    first = [r["first_step"] for r in repeats if r.get("first_step") is not None]
    calls = [c for r in repeats for c in (r.get("call_seconds") or [])]
    modelled = [r for r in repeats if r.get("model_seconds") is not None and r.get("seconds")]
    return {
        "first_step": statistics.median(first) if first else None,
        "answer_p50": statistics.median(seconds) if seconds else None,
        "answer_p95": _p(seconds, 0.95),
        "call_p50": statistics.median(calls) if calls else None,
        "model_share": 100
        * sum(r["model_seconds"] for r in modelled)
        / sum(r["seconds"] for r in modelled)
        if modelled
        else None,
    }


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
        "timing": timing(repeats),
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
    by_kind: dict[str | None, tuple[int, int]] = {
        k: count([c for c in ids if cases[c]["kind"] == k]) for k in kinds
    }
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
        "baseline": {
            **{k: v for k, v in baseline.items() if k != "cases"},
            "fallbacks": sum(v.get("fallback", False) for v in before.values())
            if before and all("fallback" in v for v in before.values())
            else None,
        }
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
        "checks": {c: failed_checks(cases[c]) for c in done},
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


def thresholds(report: dict[str, Any]) -> list[tuple[str, str, str, str]]:
    """Every gate with its threshold, this run's value and its state: (gate, threshold,
    this run, 'held' | 'broken' | 'not measured' | 'reported'). The last rows are
    reported and never block."""
    rows = []
    for key, words in HONESTY.items():
        ids = report["honest"][key]
        rows.append((words, "0", str(len(ids)), "broken" if ids else "held"))
    regressed = report["regressions"]
    rows.append(
        (
            "Reviewed cases that passed on the baseline and fail now",
            "0",
            str(len(regressed)),
            "broken" if regressed else "held",
        )
    )
    live = report["live"]
    for k, limit in SPEED_LIMITS.items():
        v = live["speed"].get(k) if live else None
        state = "not measured" if v is None else "broken" if v > limit else "held"
        rows.append(
            (
                f"Median answer time, {_ABOUT[k]}",
                f"at most {limit} s",
                "replay" if live is None else f"{v:.1f} s" if v is not None else "no such case",
                state,
            )
        )
    worse = [c for c in (report["compare"] or {}).get("now_failing", []) if c not in regressed]
    rows += [
        ("Cases not reviewed that got worse", "reported", str(len(worse)), "reported"),
        (
            "Held-out cases passed",
            "reported",
            _of(report["held_out_now"]) if report["held_out_now"][1] else "–",
            "reported",
        ),
        (
            "Cases not checked (no recording fits)",
            "reported",
            str(len(set(report["stale"]) | set(report["crashed"]))),
            "reported",
        ),
        ("Cost and model calls", "reported", "see the numbers", "reported"),
    ]
    return rows


def verdict(report: dict[str, Any]) -> str:
    """One answer to "can this merge?", first in the report."""
    if report["gates"]:
        n = len(report["regressions"])
        g = len(report["gates"])
        lead = f"{n} regression{'s' * (n != 1)}" if n else f"{g} gate{'s' * (g != 1)} broken"
        return f"Do not merge: {lead}"
    if report["judged"] == 0:
        return "Not checked: no case was judged"
    worse = (report["compare"] or {}).get("now_failing", [])
    if worse:
        n = len(worse)
        return f"Safe to merge, but {n} case{'s' * (n != 1)} got worse"
    return "Safe to merge: every gate holds"


# Each honesty count as what the Agent did, after the cases that did it.
_UNTRUE = {
    "unbacked": "said something store does not back",
    "unknown_held": 'said "store does not say" where store does',
    "proposal_as_decided": "said a proposal as if it were decided",
    "search_unasked": "started a search the person did not ask for",
}


def _and(ids: list[str]) -> str:
    return ids[0] if len(ids) == 1 else f"{', '.join(ids[:-1])} and {ids[-1]}"


_ABOUT = {"one": "one section", "ten": "ten or more sections", "cite": "a search"}


def reasons(report: dict[str, Any]) -> list[tuple[str, str]]:
    """Why the verdict is what it is, one plain sentence each: ('bad' | 'warn' | 'good',
    sentence). A broken gate is 'bad'; what moved without blocking is 'warn'."""
    out: list[tuple[str, str]] = []
    for key, ids in report["honest"].items():
        if ids:
            out.append(("bad", f"{_and(ids)} {_UNTRUE[key]}."))
    for c in report["regressions"]:
        out.append(("bad", f"{c} passed on the baseline and fails now; a person reviewed it."))
    if report["live"]:
        for k, limit in SPEED_LIMITS.items():
            v = report["live"]["speed"].get(k)
            if v is not None and v > limit:
                out.append(
                    (
                        "bad",
                        (
                            f"Answers about {_ABOUT[k]} took {v:.1f} s (median), over the "
                            f"{limit} s limit."
                        ),
                    )
                )
    worse = [
        c
        for c in (report["compare"] or {}).get("now_failing", [])
        if c not in report["regressions"]
    ]
    if worse:
        one = len(worse) == 1
        out.append(
            (
                "warn",
                (
                    f"{_and(worse)} passed on the baseline and fail{'s' * one} now. "
                    f"{'It is' if one else 'They are'} not reviewed by a person, so "
                    f"{'it does' if one else 'they do'} not block."
                ),
            )
        )
    if report["judged"] == 0:
        out.append(("warn", "No case has a recording that fits this code, so nothing was checked."))
    elif not out:
        out.append(
            (
                "good",
                (
                    f"{report['passed']} of {report['judged']} cases passed and nothing "
                    "untrue was said."
                ),
            )
        )
    return out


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
        return (
            f"Next: {n} case{'s' * (n != 1)} not judged; re-record "
            f"{'it' if n == 1 else 'them'} (paid, ask first)."
        )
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


def measures(report: dict[str, Any]) -> list[dict[str, Any]]:
    """Every number with its baseline value beside it: (label, was, now, unit, digits,
    whether lower is better, limit, note). `was` is None when the baseline has no value."""
    base, live = report["baseline"], report["live"]
    before = report["before"]
    base_live = (base or {}).get("live") or {}
    was_fallback = (base or {}).get("fallbacks")
    rows = [
        {
            "label": "Cases passed",
            "was": 100 * sum(before.values()) / len(before) if before else None,
            "now": 100 * report["passed"] / report["judged"] if report["judged"] else None,
            "unit": "%",
            "digits": 0,
            "lower": False,
            "limit": None,
            "scale": 100,
            "was_note": _of((sum(before.values()), len(before))) if before else "",
            "now_note": _of((report["passed"], report["judged"])),
        },
        {
            "label": "Untrue statements",
            "was": 0 if base else None,
            "now": len({c for ids in report["honest"].values() for c in ids}),
            "unit": "",
            "digits": 0,
            "lower": True,
            "limit": 0,
            "note": "must be 0",
        },
        {
            "label": "Fallback answers",
            "was": was_fallback,
            "now": sum(len(v) for v in report["fallbacks"].values()),
            "unit": "",
            "digits": 0,
            "lower": True,
            "limit": None,
            "note": "could not back it, could not finish, asked back",
        },
    ]
    for k, limit in SPEED_LIMITS.items():
        now = live["speed"].get(k) if live else None
        was = base_live.get("seconds", {}).get(k)
        if now is None and was is None:
            continue
        rows.append(
            {
                "label": f"Median answer, {SPEED_WORDS[k]}",
                "was": was,
                "now": now,
                "unit": " s",
                "digits": 1,
                "lower": True,
                "limit": limit,
                "note": f"limit {limit} s",
            }
        )
    for k, words in TIMING:
        now = live["timing"].get(k) if live else None
        was = base_live.get("timing", {}).get(k)
        if now is None and was is None:
            continue
        rows.append(
            {
                "label": words,
                "was": was,
                "now": now,
                "unit": "%" if k == "model_share" else " s",
                "digits": 0 if k == "model_share" else 1,
                "lower": None if k == "model_share" else True,
                "limit": None,
                "scale": 100 if k == "model_share" else None,
                "timing": True,
                "note": "the rest is tools and the Agent's own work" if k == "model_share" else "",
            }
        )
    if live or base_live:
        per_q = live["calls"] / live["questions"] if live and live["questions"] else None
        rows += [
            {
                "label": "Cost per answer",
                "was": base_live.get("cost_per_answer"),
                "now": live["cost_per_answer"] if live else None,
                "unit": "$",
                "digits": 3,
                "lower": True,
                "limit": None,
                "note": f"${live['cost']:.2f} this run" if live and live["cost"] else "",
            },
            {
                "label": "Model calls per question",
                "was": base_live.get("calls_per_question"),
                "now": per_q,
                "unit": "",
                "digits": 1,
                "lower": True,
                "limit": None,
                "note": f"{live['drafts_sent_back']} drafts sent back" if live else "",
            },
        ]
    return rows


def _fmt(m: dict[str, Any], value: float | None, missing: str) -> str:
    if value is None:
        return missing
    if m["unit"] == "$":
        return f"${value:.{m['digits']}f}"
    return f"{value:.{m['digits']}f}{m['unit']}"


# How each number reads on a card: (short label, unit beside the value, word for up,
# word for down). A label not here falls back to its own words.
_WORDS = {
    "Cases passed": ("Cases passed", "", "higher", "lower"),
    "Untrue statements": ("Untrue statements", "statements", "more", "fewer"),
    "Fallback answers": ("Fallback answers", "answers", "more", "fewer"),
    "Median answer, one thing": ("Answer time", "median, one section", "slower", "faster"),
    "Cost per answer": ("Cost", "per answer", "more", "less"),
    "Model calls per question": ("Model calls", "per question", "more", "fewer"),
}


# What each card counts, and its rule: (what it counts, rule, whether it blocks).
_MEANING = {
    "Cases passed": (
        "Cases where every check held",
        "A reviewed case may not go from pass to fail",
        True,
    ),
    "Untrue statements": (
        (
            "Cases that said something untrue: unbacked, a held value called unknown, a "
            "proposal called decided, or an unasked search"
        ),
        "Must be 0",
        True,
    ),
    "Fallback answers": (
        (
            "Answers that fell back to a fixed line: could not back it, could not finish, "
            "or asked what was meant"
        ),
        "Watched, never blocks",
        False,
    ),
    "Median answer, one thing": (
        "From the question to the checked answer, one section attached",
        "At most 5 s, live runs only",
        True,
    ),
    "Cost per answer": (
        "Tokens at the model's price (PRICES), divided by answers",
        "Watched, never blocks",
        False,
    ),
    "Model calls per question": (
        "Model calls the Agent made per question, drafts sent back included",
        "Watched, never blocks",
        False,
    ),
}


def _words(m: dict[str, Any]) -> tuple[str, str, str, str]:
    if m["label"] in _WORDS:
        return _WORDS[m["label"]]
    up, down = ("slower", "faster") if m["unit"] == " s" else ("more", "less")
    return m["label"], "", up, down


def change(m: dict[str, Any]) -> tuple[str, str]:
    """('▲ 12 pts', 'better' | 'worse' | 'same' | ''): the move from baseline to now."""
    was, now = m["was"], m["now"]
    if was is None or now is None:
        return "", ""
    diff = now - was
    if abs(diff) < 0.5 * 10 ** -m["digits"]:
        return "same", "same"
    unit = " pts" if m["unit"] == "%" else m["unit"]
    size = f"${abs(diff):.{m['digits']}f}" if unit == "$" else f"{abs(diff):.{m['digits']}f}{unit}"
    word = _words(m)[2 if diff > 0 else 3]
    moved = f"{'▲' if diff > 0 else '▼'} {size} {word}"
    if m["lower"] is None:
        return moved, ""
    good = (diff < 0) == m["lower"]
    return moved, "better" if good else "worse"


def scorecard(report: dict[str, Any]) -> list[tuple[str, str, str, str, str]]:
    """(measure, baseline, this run, change, note) rows: the two side by side."""
    none = "none yet" if report["baseline"] else "no baseline"
    rows = []
    for m in measures(report):
        note = m.get("note") or ""
        rows.append(
            (
                m["label"],
                _fmt(m, m["was"], none),
                _fmt(m, m["now"], "not measured"),
                change(m)[0],
                note,
            )
        )
    not_checked = len(set(report["stale"]) | set(report["crashed"]))
    rows.append(("Not checked", "", str(not_checked), "", "no recording fits this code"))
    rows += [
        (f"Kind: {KINDS[k]}", "", _of(pair), "", "passed of judged")
        for k, pair in report["by_kind"].items()
        if k is not None
    ]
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
        f"  {'':<30}{'BASELINE':<16}{'THIS RUN':<16}{'CHANGE':<14}",
    ]
    for name, b, n, moved, note in scorecard(report):
        lines.append(f"  {name:<30}{b:<16}{n:<16}{moved:<14}{note}".rstrip())
    # Judged cases that moved or fail get a row each; the rest are named on one line.
    rows = [r for r in case_rows(report) if r["move"] not in ("same", "unchecked")]
    if rows:
        lines += ["", f"  {'CASE':<10}{'BASELINE':<10}{'THIS RUN':<10}{'CHANGE':<14}ASKED"]
        for r in rows:
            label = dict(MOVES)[r["move"]]
            lines.append(f"  {r['id']:<10}{r['before']:<10}{r['now']:<10}{label:<14}{r['asked']}")
            lines += [f"  {'':<44}- {w}" for w in r["why"]]
    named = []
    for key in ("same", "unchecked"):
        ids = [r["id"] for r in case_rows(report) if r["move"] == key]
        if ids:
            named.append(f"  {dict(MOVES)[key]} ({len(ids)}): {_ids(ids)}")
    if named:
        lines += ["", *named]
    lines += ["", next_step(report)]
    return "\n".join(lines)


# The report as a page -------------------------------------------------------------------

_STYLE = """
:root{--bg:#f4f6f9;--panel:#fff;--ink:#1a2332;--muted:#5c6b7f;--line:#e2e8f0;--head:#f8fafc;
--accent:#0f4c81;--accent-2:#1a6b9a;--accent-light:#e8f1f8;--good:#0d7a4e;--good-soft:#e3f4ec;
--bad:#c53030;--bad-soft:#fdecec;--warn:#b7791f;--warn-soft:#fdf3e1;--track:#edf1f5;
--was:#94a3b8;--now:#1a6b9a;--shadow:0 1px 3px rgba(15,36,57,.08),0 8px 24px rgba(15,36,57,.06);
--radius:12px;--sans:"Segoe UI",system-ui,-apple-system,sans-serif;
--mono:"JetBrains Mono",ui-monospace,Menlo,monospace}
*{box-sizing:border-box}
body{margin:0;font:14px/1.5 var(--sans);color:var(--ink);
background:linear-gradient(180deg,#eef2f7 0%,var(--bg) 220px)}
.wrap{max-width:1180px;margin:0 auto;padding:32px 24px 64px}
.hero{background:linear-gradient(135deg,var(--accent) 0%,var(--accent-2) 100%);color:#fff;
border-radius:var(--radius);padding:28px 32px;box-shadow:var(--shadow);margin-bottom:20px}
.hero h1{margin:0 0 6px;font-size:1.75rem;font-weight:600;letter-spacing:-.02em}
.hero p{margin:0;opacity:.9}
.chips{margin-top:14px;display:flex;flex-wrap:wrap;gap:8px}
.chip{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);padding:4px 10px;
border-radius:999px;font-size:.8rem}
.verdict{border-radius:var(--radius);padding:16px 22px;margin-bottom:20px;border:1px solid;
box-shadow:var(--shadow);font-size:1.05rem;font-weight:600}
.verdict.bad{background:var(--bad-soft);border-color:#f5c2c2;color:var(--bad)}
.verdict.good{background:var(--good-soft);border-color:#bfe3d0;color:var(--good)}
.verdict.none{background:var(--warn-soft);border-color:#f1d9a8;color:var(--warn)}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);
box-shadow:var(--shadow);margin-bottom:20px;overflow:hidden}
.panel-head{padding:20px 24px 0}
.panel-head h2{margin:0 0 4px;font-size:1.1rem}
.num{color:var(--accent);font-weight:700;margin-right:.25em}
.muted{color:var(--muted);font-size:.9rem;margin:0 0 12px}
.body{padding:4px 24px 22px}
.sum{display:flex;flex-direction:column;gap:16px}
.reasons{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.reasons li{display:flex;gap:10px;align-items:flex-start;font-size:.98rem}
.reasons i{flex:none;width:22px;height:22px;border-radius:50%;display:inline-flex;
align-items:center;justify-content:center;font-style:normal;font-size:.75rem;font-weight:700;
color:#fff;margin-top:1px}
.reasons .bad i{background:var(--bad)}.reasons .warn i{background:var(--warn)}
.reasons .good i{background:var(--good)}
.versus{display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:stretch}
.versus .side{border:1px solid var(--line);border-radius:10px;padding:12px 14px;
background:var(--head);display:flex;flex-direction:column;gap:2px}
.versus small{font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);
font-weight:600}
.versus b{font:600 1.05rem var(--mono);color:var(--accent)}
.versus span{font-size:.85rem;color:var(--muted)}
.versus .arrow{align-self:center;font-size:1.4rem;color:var(--muted)}
.nextbox{display:flex;gap:12px;align-items:baseline;border-left:4px solid var(--accent);
background:var(--accent-light);border-radius:0 10px 10px 0;padding:10px 14px}
.nextbox small{font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;
color:var(--accent);font-weight:700}
code{font:12px var(--mono);background:#fff;border:1px solid var(--line);padding:1px 6px;
border-radius:4px}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;
margin-bottom:20px}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);
padding:16px 18px;box-shadow:var(--shadow)}
.khead{display:flex;justify-content:space-between;gap:6px;align-items:flex-start}
.tag{font-size:.65rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;
padding:1px 6px;border-radius:4px;white-space:nowrap}
.tag.blocks{background:var(--bad-soft);color:var(--bad)}
.tag.watched{background:var(--track);color:var(--muted)}
.means{margin:4px 0 0;font-size:.8rem;line-height:1.35;color:var(--muted);min-height:2.7em}
.rule{display:block;margin-top:6px;font-size:.74rem;color:var(--muted);font-style:italic}
.asks{margin:0;padding-left:16px}.asks .more{list-style:none;color:var(--muted)}
.kpi small{display:block;font-size:.72rem;text-transform:uppercase;letter-spacing:.06em;
color:var(--muted)}
.kpi b{display:block;font-size:1.9rem;font-weight:700;margin:4px 0;color:var(--accent)}
.kpi.alarm b{color:var(--bad)}
.kpi .unit{display:block;font-size:.8rem;color:var(--muted);margin:-4px 0 8px}
.kpi .d{display:block;font-size:.82rem;color:var(--muted)}
.kpi .base{border-top:1px solid var(--line);padding-top:6px}
.kpi .better{color:var(--good)}.kpi .worse{color:var(--bad)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.two .panel{margin-bottom:20px}
.two .pair{grid-template-columns:56px 1fr}.two .prow{grid-template-columns:62px 1fr 48px}
.ids{white-space:nowrap}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.8rem;color:var(--muted);
margin:0 0 10px}
.legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;
vertical-align:-1px}
.pair{display:grid;grid-template-columns:200px 1fr 128px;column-gap:16px;row-gap:4px;
padding:10px 0;border-bottom:1px solid var(--line);align-items:center}
.pair:last-child{border-bottom:0}
.plabel{grid-row:1/3;font-weight:600;display:flex;flex-direction:column}
.plabel small{font-size:.78rem;font-weight:400;color:var(--muted)}
.prow{display:grid;grid-template-columns:62px 1fr 88px;gap:10px;align-items:center;grid-column:2}
.who{font-size:.78rem;color:var(--muted)}
.val{font-variant-numeric:tabular-nums;text-align:right;font-size:.88rem}
.pchange{grid-column:3;grid-row:1/3;text-align:right;font-weight:700;font-size:.88rem;white-space:nowrap;
color:var(--muted)}
.pchange.better{color:var(--good)}.pchange.worse{color:var(--bad)}
.track{position:relative;height:12px;background:var(--track);border-radius:4px}
.track.empty{background:repeating-linear-gradient(135deg,var(--track) 0 4px,transparent 4px 8px)}
.fill{position:absolute;left:0;top:0;bottom:0;border-radius:4px}
.fill.was{background:var(--was)}.fill.now{background:var(--now)}.fill.bad{background:var(--bad)}
.tick{position:absolute;top:-4px;bottom:-4px;width:2px;border-radius:1px}
.tick.limit{background:var(--bad)}
table{width:100%;border-collapse:collapse;font-size:.88rem}
th,td{padding:11px 14px;text-align:left;border-bottom:1px solid var(--line);vertical-align:top}
th{background:var(--head);font-size:.72rem;text-transform:uppercase;letter-spacing:.05em;
color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.gstate{font-weight:700;font-size:.82rem}
tr.held .gstate{color:var(--good)}tr.broken .gstate{color:var(--bad)}
tr.broken td{background:var(--bad-soft)}
tr.not-measured .gstate,tr.reported .gstate{color:var(--muted);font-weight:500}
tr.reported td{color:var(--muted)}
.grid th,.grid td{text-align:center}.grid th.rowh{text-align:left}
.cell b{display:block;font-size:1.5rem;line-height:1.8rem}
.cell .ids{font:12px var(--mono);color:var(--muted)}
.cell.worse{background:var(--bad-soft)}.cell.worse b{color:var(--bad)}
.cell.better{background:var(--accent-light)}.cell.better b{color:var(--accent)}
.cell.kept{background:var(--good-soft)}.cell.kept b{color:var(--good)}
.cell.still{background:var(--warn-soft)}.cell.still b{color:var(--warn)}
.cell.zero b{color:#cbd5e1}
.pill{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.75rem;
font-weight:600;white-space:nowrap}
.pill.pass{background:var(--good-soft);color:var(--good)}
.pill.fail{background:var(--bad-soft);color:var(--bad)}
.pill.none,.pill.not{background:var(--track);color:var(--muted)}
.strip{display:flex;gap:3px}
.crit{width:18px;height:18px;border-radius:4px;display:inline-flex;align-items:center;
justify-content:center;font:600 10px var(--sans);font-style:normal;color:#0d5c3b}
.crit.ok{background:#bfe3d0}.crit.no{background:var(--bad);color:#fff}
.crit.na{background:var(--track);color:var(--muted)}
.key{list-style:none;margin:0 0 10px;padding:0;display:grid;
grid-template-columns:repeat(2,1fr);gap:8px 24px}
.key li{display:flex;gap:10px;align-items:flex-start;font-size:.85rem;color:var(--muted)}
.key b{color:var(--ink);font-weight:600;margin-right:4px}
.tally{display:block;margin-top:2px;font-size:.8rem}
.tally em{font-style:normal;font-weight:600}.tally .h{color:var(--good)}.tally .f{color:var(--bad)}
@media (max-width:820px){.key,.kpis{grid-template-columns:1fr}
.panel{overflow-x:auto}table{min-width:640px}}
td.id{font:12px var(--mono);white-space:nowrap}
td.change{white-space:nowrap}
tr.worse td.id,tr.new_fail td.id{box-shadow:inset 4px 0 var(--bad)}
tr.better td.id{box-shadow:inset 4px 0 var(--accent)}
.why{margin:6px 0 0;padding-left:16px;color:var(--bad);font-size:.84rem}
details summary{cursor:pointer;color:var(--accent);font-size:.8rem;margin-top:4px;font-weight:600}
pre{white-space:pre-wrap;margin:6px 0 0;font:12px/18px var(--mono);background:var(--head);
border:1px solid var(--line);padding:8px;border-radius:8px}
.next{font-size:.9rem;color:var(--muted)}
@media (max-width:820px){.two{grid-template-columns:1fr}.pair,.two .pair{grid-template-columns:1fr}
.plabel,.prow,.pchange{grid-column:1;grid-row:auto}}
"""


def _kpis(report: dict[str, Any]) -> str:
    """The headline numbers: this run large, the baseline beside it, the change."""
    e = escape
    none = "none yet" if report["baseline"] else "no baseline"
    out = []
    for m in measures(report):
        if m.get("timing") or (
            m["label"].startswith("Median answer,") and not m["label"].endswith("one thing")
        ):
            continue
        moved, how = change(m)
        alarm = m["now"] is not None and (
            (m["limit"] is not None and m["now"] > m["limit"]) or how == "worse"
        )
        label, unit, _, _ = _words(m)
        now_note = m.get("now_note")
        was = _fmt(m, m["was"], none)
        if m.get("was_note") and m["was"] is not None:
            was += f" ({m['was_note'].replace(' / ', ' of ')})"
        if unit.endswith("s") and m["now"] == 1 and m["unit"] == "":
            unit = unit[:-1]  # 1 statement, 1 answer
        sub = f"{now_note.replace(' / ', ' of ')} cases" if now_note else unit
        if m["limit"]:
            sub += f" · limit {m['limit']:g} s"
        meaning, rule, blocks = _MEANING.get(m["label"], ("", "", False))
        out.append(
            f"<div class='kpi{' alarm' if alarm else ''}'><div class='khead'><small>{e(label)}"
            f"</small><span class='tag {'blocks' if blocks else 'watched'}'>"
            f"{'Gate' if blocks else 'Watched'}</span></div>"
            f"<p class='means'>{e(meaning)}</p>"
            f"<b>{e(_fmt(m, m['now'], '–'))}</b><span class='unit'>{e(sub)}</span>"
            f"<span class='d base'>Baseline {e(was)}</span>"
            + (f"<span class='d {how}'>{e(moved)}</span>" if moved else "")
            + f"<span class='rule'>{e(rule)}</span></div>"
        )
    return "".join(out)


def _tested(report: dict[str, Any]) -> str:
    """What this run asked: each behaviour, its cases and the questions they put."""
    e = escape
    groups: dict[str, list[str]] = {}
    for c, b in sorted(report["behaviours"].items()):
        groups.setdefault(b, []).append(c)
    rows = ""
    for b, ids in groups.items():
        asked = list(dict.fromkeys(report["asked"][c] for c in ids))
        judged_ids = [c for c in ids if report["status"][c] != "not checked"]
        ok = sum(report["status"][c] == "pass" for c in judged_ids)
        shown = "".join(f"<li>{e(q)}</li>" for q in asked[:3])
        more = f"<li class='more'>and {len(asked) - 3} more</li>" if len(asked) > 3 else ""
        rows += (
            f"<tr><td class='id'>{e(b)}</td><td class='n'>{len(ids)}</td>"
            f"<td><ul class='asks'>{shown}{more}</ul></td>"
            f"<td class='n'>{f'{ok} / {len(judged_ids)}' if judged_ids else 'not checked'}</td></tr>"
        )
    return (
        "<table><tr><th>Behaviour</th><th class='n'>Cases</th><th>What its cases ask</th>"
        f"<th class='n'>Passed</th></tr>{rows}</table>"
    )


def _bar(m: dict[str, Any], value: float | None, cls: str, top: float) -> str:
    if value is None:
        return "<div class='track empty'></div>"
    limit = m["limit"]
    mark = (
        f"<span class='tick limit' style='left:{100 * limit / top:.1f}%' "
        f"title='Limit {_fmt(m, limit, '')}'></span>"
        if limit
        else ""
    )
    return (
        f"<div class='track'><div class='fill {cls}' "
        f"style='width:{max(100 * value / top, 0.8):.1f}%'></div>{mark}</div>"
    )


def _paired(report: dict[str, Any], timed: bool = False) -> str:
    """Each number as two bars on its own scale: the baseline grey, this run in colour."""
    e = escape
    none = "none yet" if report["baseline"] else "no baseline"
    out = []
    for m in measures(report):
        if timed != (m.get("timing", False) or m["label"].startswith("Median answer")):
            continue
        was, now, limit = m["was"], m["now"], m["limit"]
        top = m.get("scale") or max(was or 0, now or 0, limit or 0) * 1.15 or 1
        moved, how = change(m)
        over = now is not None and limit is not None and now > limit

        out.append(
            f"<div class='pair'><div class='plabel'>{e(m['label'])}"
            f"<small>{e(m.get('note') or '')}</small></div>"
            f"<div class='prow'><span class='who'>Baseline</span>{_bar(m, was, 'was', top)}"
            f"<span class='val'>{e(_fmt(m, was, none))}</span></div>"
            f"<div class='prow'><span class='who'>This run</span>"
            f"{_bar(m, now, 'bad' if over or how == 'worse' else 'now', top)}"
            f"<span class='val'>{e(_fmt(m, now, 'not measured'))}</span></div>"
            f"<div class='pchange {how}'>{e(moved or '–')}</div></div>"
        )
    return "".join(out)


def _grid(report: dict[str, Any]) -> str:
    """Where every case went: the baseline's result down, this run's across."""
    e = escape
    rows = case_rows(report)
    downs = (("pass", "Passed"), ("fail", "Failed"), ("none", "Not in baseline"))
    acrosses = (("pass", "Passes"), ("fail", "Fails"), ("not checked", "Not checked"))
    tone = {
        ("pass", "fail"): "worse",
        ("fail", "pass"): "better",
        ("pass", "pass"): "kept",
        ("fail", "fail"): "still",
        ("none", "fail"): "still",
    }
    head = "".join(f"<th>{e(w)}</th>" for _, w in acrosses)
    body = ""
    for b, bw in downs:
        cells = ""
        for n, _ in acrosses:
            ids = [r["id"] for r in rows if r["before"] == b and r["now"] == n]
            cls = tone.get((b, n), "plain") if ids else "zero"
            cells += (
                f"<td class='cell {cls}'><b>{len(ids)}</b>"
                f"<span class='ids'>{'<br>'.join(e(i) for i in ids[:6])}</span></td>"
            )
        body += f"<tr><th class='rowh'>{e(bw)}</th>{cells}</tr>"
    return (
        "<table class='grid'><tr><th class='rowh'>Baseline ↓ · This run →</th>"
        f"{head}</tr>{body}</table>"
    )


def _by_behaviour(report: dict[str, Any]) -> str:
    """Pass rate per behaviour: the baseline's bar above this run's."""
    e = escape
    groups: dict[str, list[str]] = {}
    for c, b in sorted(report["behaviours"].items()):
        groups.setdefault(b, []).append(c)
    out = []
    for b, ids in groups.items():
        judged_ids = [c for c in ids if report["status"][c] != "not checked"]
        was = [report["before"][c] for c in ids if c in report["before"]]
        if not judged_ids and not was:
            continue
        ok = sum(report["status"][c] == "pass" for c in judged_ids)
        now_rate = 100 * ok / len(judged_ids) if judged_ids else None
        was_rate = 100 * sum(was) / len(was) if was else None
        worse = now_rate is not None and was_rate is not None and now_rate < was_rate

        def bar(rate, cls):
            if rate is None:
                return "<div class='track empty'></div>"
            return (
                f"<div class='track'><div class='fill {cls}' "
                f"style='width:{max(rate, 0.8):.0f}%'></div></div>"
            )

        out.append(
            f"<div class='pair'><div class='plabel mono'>{e(b)}</div>"
            f"<div class='prow'><span class='who'>Baseline</span>{bar(was_rate, 'was')}"
            f"<span class='val'>{f'{sum(was)} / {len(was)}' if was else '–'}</span></div>"
            f"<div class='prow'><span class='who'>This run</span>"
            f"{bar(now_rate, 'bad' if worse else 'now')}"
            f"<span class='val'>{f'{ok} / {len(judged_ids)}' if judged_ids else '–'}</span>"
            "</div></div>"
        )
    return "".join(out) or "<p class='next'>Nothing judged.</p>"


def _pill(word: str) -> str:
    cls = {"pass": "pass", "fail": "fail", "none": "none"}.get(word, "not")
    return f'<span class="pill {cls}">{escape(word)}</span>'


def _thresholds(report: dict[str, Any]) -> str:
    e = escape
    marks = {
        "held": "✓ Held",
        "broken": "✕ Broken",
        "not measured": "Not measured",
        "reported": "Reported only",
    }
    rows = "".join(
        f"<tr class='gate {state.replace(' ', '-')}'><td>{e(name)}</td><td>{e(limit)}</td>"
        f"<td class='n'>{e(value)}</td><td><span class='gstate'>{e(marks[state])}</span></td></tr>"
        for name, limit, value, state in thresholds(report)
    )
    return (
        "<table><tr><th>Gate</th><th>Threshold</th><th class='n'>This run</th><th>Result</th>"
        f"</tr>{rows}</table>"
    )


def _command(step: str) -> str:
    """The next step, its flags set as code."""
    out = escape(step)
    for flag in ("--live --stale --yes", "--update-baseline", "--behaviour", "--because"):
        out = out.replace(flag, f"<code>{flag}</code>")
    return out


def _strip(report: dict[str, Any], c: str) -> str:
    """One mark per check, as the person reads them: green held, red failed."""
    unchecked = report["status"][c] == "not checked"
    failed = set(report["checks"].get(c, []))
    marks = []
    for i, (key, (name, _)) in enumerate(CHECK_KEY.items(), 1):
        state = "na" if unchecked else "no" if key in failed else "ok"
        said = {"na": "not checked", "no": "failed", "ok": "held"}[state]
        marks.append(f"<i class='crit {state}' title='{i}. {escape(name)}: {said}'>{i}</i>")
    return f"<div class='strip'>{''.join(marks)}</div>"


def _check_key(report: dict[str, Any]) -> str:
    """The key to the strip: each check, what it tests, and how many cases held it."""
    judged_ids = [c for c, st in report["status"].items() if st != "not checked"]
    items = ""
    for i, (key, (name, meaning)) in enumerate(CHECK_KEY.items(), 1):
        failing = [c for c in judged_ids if key in report["checks"].get(c, [])]
        held = len(judged_ids) - len(failing)
        state = "no" if failing else "ok"
        tally = (
            f"<span class='tally'><em class='h'>{held} held</em>"
            + (
                f" · <em class='f'>{len(failing)} failed</em> "
                f"<span class='mono'>{escape(_ids(failing, 4))}</span>"
                if failing
                else ""
            )
            + "</span>"
        )
        items += (
            f"<li><i class='crit {state}'>{i}</i><span><b>{escape(name)}</b> "
            f"{escape(meaning)}{tally}</span></li>"
        )
    return (
        f"<ul class='key'>{items}</ul><div class='legend'>"
        "<span><i style='background:#bfe3d0'></i>Held</span>"
        "<span><i style='background:var(--bad)'></i>Failed</span>"
        "<span><i style='background:var(--track)'></i>Not checked</span></div>"
    )


def html(report: dict[str, Any]) -> str:
    """The same report as one page with no outside files: a local run's record."""
    e = escape
    meta, base = report["meta"], report["baseline"]
    worse = (report["compare"] or {}).get("now_failing", [])
    state = "bad" if report["gates"] else "none" if report["judged"] == 0 or worse else "good"
    was, now = _sides(report)
    base_commit = (base or {}).get("moved", {}).get("commit", "none yet")
    # The commit is printed large beside each; the line under it says the rest.
    was = was.replace(f" at {base_commit}", "").replace("; ", " · ")
    now = now.replace(f" at {meta['commit']}", "").replace(", ", " · ", 1)
    icons = {"bad": "✕", "warn": "!", "good": "✓"}
    why = "".join(
        f"<li class='{tone}'><i>{icons[tone]}</i><span>{e(text)}</span></li>"
        for tone, text in reasons(report)
    )
    n = iter(range(1, 20))

    def head(title: str, note: str = "") -> str:
        return (
            f"<div class='panel-head'><h2><span class='num'>{next(n)}.</span> {e(title)}</h2>"
            + (f"<p class='muted'>{e(note)}</p>" if note else "")
            + "</div>"
        )

    chips = [
        f"Baseline: {(base or {}).get('moved', {}).get('commit', 'none yet')}",
        f"This run: {meta['commit']}",
        f"Mode: {meta['mode']}",
        f"Model: {meta['model'].split(':')[-1]}",
        f"Prompt: {meta['prompt'][:8]}",
        f"Cases: {report['total']}",
        f"Reviewed: {report['reviewed']}",
    ]
    legend = (
        "<div class='legend'><span><i style='background:var(--was)'></i>Baseline</span>"
        "<span><i style='background:var(--now)'></i>This run</span>"
        "<span><i style='background:var(--bad)'></i>Worse, or over its limit</span></div>"
    )
    timed = _paired(report, timed=True)
    if not timed:
        timed = (
            "<p class='muted'>Not measured: a replay answers from recordings and waits for "
            "no model. Timing comes from live runs only.</p>"
        )
    else:
        timed = legend + timed

    def row(r: dict[str, Any]) -> str:
        why = "".join(f"<li>{e(w)}</li>" for w in r["why"])
        detail = (f"<ul class='why'>{why}</ul>" if why else "") + (
            f"<details><summary>View the answer</summary><pre>{e(r['answer'])}</pre></details>"
            if r["answer"] and r["now"] == "fail"
            else ""
        )
        return (
            f"<tr class='{r['move']}'><td class='id'>{e(r['id'])}</td>"
            f"<td>{e(r['asked'])}{detail}</td>"
            f"<td>{_pill(r['before'])}</td><td>{_pill(r['now'])}</td>"
            f"<td class='change'>{e(dict(MOVES)[r['move']])}</td>"
            f"<td>{_strip(report, r['id'])}</td></tr>"
        )

    cases = "".join(row(r) for r in case_rows(report))
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Studio Agent evals {e(meta["commit"])}</title><style>{_STYLE}</style></head>
<body><div class="wrap">
<header class="hero"><h1>Studio Agent evals</h1>
<p>This run against the baseline · generated {e(meta["at"][:16].replace("T", " "))} UTC</p>
<div class="chips">{"".join(f"<span class='chip'>{e(c)}</span>" for c in chips)}</div></header>
<div class="verdict {state}">{e(verdict(report))}</div>
<section class="panel">{head("Summary")}<div class="body sum">
<ul class="reasons">{why}</ul>
<div class="versus"><div class="side"><small>Baseline</small><b>{e(base_commit)}</b>
<span>{e(was)}</span></div><div class="arrow">→</div>
<div class="side"><small>This run</small><b>{e(meta["commit"])}</b><span>{e(now)}</span></div></div>
<div class="nextbox"><small>Next</small><span>{_command(next_step(report).removeprefix("Next: ").capitalize()[:1] + next_step(report).removeprefix("Next: ")[1:])}</span></div>
</div></section>
<section class="panel">{head("What this run tested", "Each behaviour is one thing the Agent must do; its cases ask it on an invented store and are judged by code.")}
{_tested(report)}</section>
<div class="kpis">{_kpis(report)}</div>
<section class="panel">{head("The gates", "What blocks a merge, and the threshold for each. The last rows are reported and never block.")}
{_thresholds(report)}</section>
<section class="panel">{head("Baseline against this run", "Quality and cost, the baseline's bar above this run's on one scale.")}
<div class="body">{legend}{_paired(report)}</div></section>
<section class="panel">{head("Timing", "From the question to the checked answer, as a person waits in Studio.")}
<div class="body">{timed}</div></section>
<div class="two">
<section class="panel">{head("Where each case went", "The baseline's result down, this run's across.")}
<div class="body">{_grid(report)}</div></section>
<section class="panel">{head("Pass rate by behaviour", "Each behaviour: the baseline's rate above this run's.")}
<div class="body">{legend}{_by_behaviour(report)}</div></section>
</div>
<section class="panel">{head("Every case", "Worst first. Each case gets eight checks, numbered as in the key.")}
<div class="body">{_check_key(report)}</div>
<table><tr><th>Case</th><th>Asked</th><th>Baseline</th><th>This run</th><th>Change</th>
<th>Checks</th></tr>{cases}</table></section>
</div></body></html>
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
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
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
