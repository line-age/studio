"""TEMPORARY: freezes what the eval runner does, before it is moved into `evals/run.py`.

Drives the runner end to end on hand-made recordings (a pass, a fail, a stale case, a
reviewed case that fails) and compares what it returns, prints and gates with a snapshot
taken from the code before the move. Deleted once the refactor is in.
"""

import dataclasses
import json
import os
import re
import sys
from pathlib import Path

import pytest

from evals import experiment as runner
from evals import replay
from evals import report as reports
from evals.cases import load
from evals.fake_store import load_world
from evals.sync import DATASET, _example

SNAPSHOT = Path(__file__).with_name("freeze_run.json")


def _draft(*statements):
    return {"statements": list(statements)}


def _recordings(world):
    s01, s02, s03 = (world["codes"][c] for c in ("s01", "s02", "s03"))
    owner = next(c for c in world["features"][s02]["claims"] if c["attribute_key"] == "owner")
    unknown = {
        "kind": "unknown",
        "text": "No source says who owns this section.",
        "refs": [{"key": "f1", "type": "feature", "id": s01}],
        "attribute": "owner",
    }
    fact = {
        "kind": "fact",
        "text": "The owner is {c1.value}, {c1.period}.",
        "refs": [{"key": "c1", "type": "claim", "id": owner["id"]}],
        "attribute": None,
    }
    # B01-003 wants the candidate named too; this leaves it out, so the case fails.
    unknown3 = {**unknown, "refs": [{"key": "f1", "type": "feature", "id": s03}]}
    read = lambda fid: {
        "content": "",
        "tool_calls": [{"name": "read_feature", "args": {"feature_id": fid}, "id": f"c_{fid}"}],
    }
    say = lambda d: {"content": json.dumps(d), "tool_calls": []}
    return {
        "B01-001": [say(_draft(unknown))],
        "B01-002": [read(s02), say(_draft(fact))],
        "B01-003": [say(_draft(unknown3))],
        # B01-004: no recording, so stale.
    }


@pytest.fixture
def recorded(tmp_path, monkeypatch):
    monkeypatch.setattr(replay, "RECORDED", tmp_path)
    world = load_world("small")
    cases = {c.id: c for c in load(["B01"])}
    for case_id, calls in _recordings(world).items():
        replay.save(case_id, runner._key(cases[case_id]), calls)
    return cases


def _plain(report):
    """The report without what changes from run to run (time, commit, seconds)."""
    out = json.loads(json.dumps(report))
    for key in ("at", "commit", "prompt"):
        out["meta"].pop(key, None)
    for case in out["cases"].values():
        for r in case["repeats"]:
            r.pop("seconds", None)
    return out


def _snap(name, value):
    have = json.loads(SNAPSHOT.read_text()) if SNAPSHOT.exists() else {}
    if os.environ.get("FREEZE_WRITE"):
        have[name] = value
        SNAPSHOT.write_text(json.dumps(have, indent=1, sort_keys=True) + "\n")
    assert value == have[name]


def test_frozen_run_local(recorded):
    cases = [recorded[c] for c in ("B01-001", "B01-002", "B01-003", "B01-004")]
    report = runner.run_local(cases, 1, "freeze")
    _snap("run_local", _plain(report))


def test_frozen_text_and_gates_with_a_reviewed_failure(recorded):
    cases = [recorded[c] for c in ("B01-001", "B01-002", "B01-003")]
    person = [dataclasses.replace(c, labeled_by="person") for c in cases]
    before = runner.run_local(cases, 1, "before")
    # As if B01-003 had passed before: a regression too.
    before["cases"]["B01-003"]["repeats"][0]["feedback"]["case_passed"]["score"] = True
    now = runner.run_local(person, 1, "now")
    text = re.sub(r"commit=\S*", "commit=X", reports.text(now, before))
    _snap("text", text)
    _snap("gates", reports.gates(now, before))
    _snap("summary", reports.summary(now))
    _snap("compare", reports.compare(now, before))


def test_frozen_main(recorded, monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["x", "--behaviour", "B01"])
    runner.main()
    out = re.sub(r"commit=\S*", "commit=X", capsys.readouterr().out)
    _snap("main", out)


def test_frozen_main_exits_1_when_a_reviewed_case_fails(recorded, monkeypatch, capsys):
    person = lambda ids=None: [dataclasses.replace(c, labeled_by="person") for c in load(ids)]
    monkeypatch.setattr(runner, "load", person)
    monkeypatch.setattr(sys, "argv", ["x", "--behaviour", "B01"])
    with pytest.raises(SystemExit) as exit_:
        runner.main()
    out = re.sub(r"commit=\S*", "commit=X", capsys.readouterr().out)
    _snap("main_gated", [exit_.value.code, out])


def test_frozen_sync_example(recorded):
    _snap("example", [DATASET, _example(recorded["B01-002"])])


def test_frozen_live_refuses_without_yes(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["x", "--behaviour", "B01", "--live"])
    runner.main()
    _snap("live_no_yes", capsys.readouterr().out)
