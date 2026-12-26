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
import json
import os
from concurrent.futures import ThreadPoolExecutor
from html import escape
from pathlib import Path
from typing import Any

from evals import baseline as baseline_file
from evals import replay
from evals.ask import (
    _entry,
    _key,
    _meta,
    _text,
    _timing,
    run_case,
)
from evals.baseline import BaselineRefused
from evals.cases import Case, load, load_core
from evals.gates import (
    CHECK_KEY,
    cost,
    judged,
    next_step,
    passed,
    read,
    reasons,
    summary,
    thresholds,
    timing,
    verdict,
)
from evals.judge import (
    HONESTY,
    check,
)
from evals.report import (
    _MEANING,
    MOVES,
    _fmt,
    _ids,
    _sides,
    _words,
    case_rows,
    change,
    measures,
    text,
)
from evals.to_langsmith import (
    DATASET,
    _example,
    sync,
    upload,
)
from evals.world import load_world

# Names the runner had before it was split, still read from here by the tests.
__all__ = ["HONESTY", "_example", "_timing", "cost", "summary", "timing"]

HERE = Path(__file__).parent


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
            "model_tools": outputs.get("model_tools", []),
            "model_calls": outputs.get("model_calls", 0),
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
        why = "".join(f"<li>{e(w)}</li>" for w in [*r["why"], *([r["path"]] if r["why"] else [])])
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

BASELINE = baseline_file.BASELINE
# Every local run is written here, as its numbers and as a page. Ignored by git.
RUNS = HERE / "runs"


def load_baseline(path: Path | None = None) -> dict[str, Any] | None:
    return baseline_file.load_baseline(path or BASELINE)


def update_baseline(
    result: dict[str, Any],
    report: dict[str, Any],
    baseline: dict[str, Any] | None,
    because: str | None,
    path: Path | None = None,
) -> None:
    baseline_file.update_baseline(result, report, baseline, because, path or BASELINE)


# The command ----------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--behaviour", action="append", help="B01; only these behaviours")
    parser.add_argument(
        "--with-keeps", action="store_true", help="also the behaviours these must keep"
    )
    parser.add_argument("--old", action="store_true", help="the older set, cases/, not core/")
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
    cases = load(args.behaviour) if args.old else load_core(args.behaviour)
    if args.behaviour and not args.with_keeps:
        cases = [c for c in cases if c.behaviour in args.behaviour]
    name = "-".join(args.behaviour) if args.behaviour else "full"
    if args.old:
        name = f"old-{name}"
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
