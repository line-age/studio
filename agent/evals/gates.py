"""Reading a run: what passed, how it compares with the baseline, and the gates it breaks."""

import math
import statistics
from typing import Any

from evals import replay
from evals.cases import KINDS, SPLITS
from evals.judge import HONESTY, honesty
from src.answer.render import fixed_lines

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
    "drawn": "Drew the wrong thing",
    "fixed_line": "Did not give its fixed line",
    "search": "Searched wrongly",
    "style": "Reads badly",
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
    "tools_ok": (
        "Right tools",
        "The model called the tools the case needs, with what decides the answer, and no more often.",
    ),
    "drawn": ("Right drawing", "Under the answer stands what the case names, and nothing else."),
    "fixed_line": ("Fixed line", "Where a fixed line is the answer, it gives that line."),
    "search": ("Search", "Search was offered, sent and written as the case expects."),
    "style": ("Reads well", "Short, facts as a list, nothing before or after the answer."),
}


def one_step_more(cases: dict[str, Any]) -> list[str]:
    """The cases whose answer took one read more than the case names: slower and dearer,
    and not failed for it."""
    return [
        c
        for c, case in cases.items()
        if any(
            (tools := r["feedback"].get("tools_ok", {})).get("score") and tools.get("comment")
            for r in case["repeats"]
        )
    ]


def path_of(case: dict[str, Any]) -> str:
    """The way the model took beside the way the case expects, for the report."""

    def way(tools: list[str], calls: object) -> str:
        return f"{', '.join(tools) or 'no tool'} in {calls} model calls"

    expects = case.get("expects") or {}
    ran = next((r for r in case["repeats"] if "model_calls" in r), None)
    if ran is None or "model_tools" not in expects:
        return ""
    took = way(ran["model_tools"], ran["model_calls"])
    return f"Took {took}; expected {way(expects['model_tools'], expects.get('most_calls', 'any'))}"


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
                r["answer"] == fixed_lines("gas")[key] for r in cases[c]["repeats"]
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
        "paths": {c: path_of(cases[c]) for c in ids},
        "one_step_more": one_step_more({c: cases[c] for c in done}),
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


def _of(pair: tuple[int, int]) -> str:
    return f"{pair[0]} / {pair[1]}"
