"""A run that has been read, as the text the command prints."""

from typing import Any

from evals.cases import KINDS
from evals.gates import SPEED_LIMITS, SPEED_WORDS, TIMING, _of, next_step, summary, verdict


def _ids(ids: list[str], limit: int = 12) -> str:
    shown = " ".join(ids[:limit])
    return shown + (f" and {len(ids) - limit} more" if len(ids) > limit else "")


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
            "path": report["paths"].get(c, ""),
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
            if r["why"] and r["path"]:
                lines.append(f"  {'':<44}  {r['path']}")
    named = []
    for key in ("same", "unchecked"):
        ids = [r["id"] for r in case_rows(report) if r["move"] == key]
        if ids:
            named.append(f"  {dict(MOVES)[key]} ({len(ids)}): {_ids(ids)}")
    if named:
        lines += ["", *named]
    if spare := report["one_step_more"]:
        lines += ["", f"  One step more than needed, let through ({len(spare)}): {_ids(spare)}"]
    lines += ["", next_step(report)]
    return "\n".join(lines)
