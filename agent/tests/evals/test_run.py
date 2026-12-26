"""The eval run: replay, the report, the baseline and its gates, the page and the upload.

End to end through `run_local` on hand-made recordings where the path matters (replay,
stale, crashed); on a run's own shape where only the reading of it does.
"""

import copy
import dataclasses
import json
from html import escape

import pytest

from evals import replay, run
from evals.cases import load
from evals.judge import check, honesty
from evals.world import load_world
from src.answer.render import fixed_lines
from tests.evals.mutations import (
    a_name_typed_in,
    a_proposal_passed_off_as_accepted,
    unknown_where_store_holds_a_value,
)
from tests.evals.test_evals import GOOD, faithful


@pytest.fixture(scope="module")
def world():
    return load_world("small")


@pytest.fixture
def cases():
    return {c.id: c for c in load(["B01"])}


def _say(draft):
    return {"content": json.dumps(draft), "tool_calls": []}


def _read(fid):
    return {
        "content": "",
        "tool_calls": [{"name": "read_feature", "args": {"feature_id": fid}, "id": f"c_{fid}"}],
    }


def _unknown(fid):
    return {
        "kind": "unknown",
        "text": "No source says who owns this section.",
        "refs": [{"key": "f1", "type": "feature", "id": fid}],
        "attribute": "owner",
    }


@pytest.fixture
def recorded(tmp_path, monkeypatch, world, cases):
    """B01-001 and B01-002 answered well, B01-003 badly (no candidate named), B01-004
    with no recording: stale."""
    monkeypatch.setattr(replay, "RECORDED", tmp_path / "recorded")
    monkeypatch.setattr(run, "BASELINE", tmp_path / "baseline.json")
    monkeypatch.setattr(run, "RUNS", tmp_path / "runs")
    s01, s02, s03 = (world["codes"][c] for c in ("s01", "s02", "s03"))
    owner = next(c for c in world["features"][s02]["claims"] if c["attribute_key"] == "owner")
    fact = {
        "kind": "fact",
        "text": "The owner is {c1.value}, {c1.period}.",
        "refs": [{"key": "c1", "type": "claim", "id": owner["id"]}],
        "attribute": None,
    }
    calls = {
        "B01-001": [_say({"statements": [_unknown(s01)]})],
        "B01-002": [_read(s02), _say({"statements": [fact]})],
        "B01-003": [_say({"statements": [_unknown(s03)]})],
    }
    for case_id, made in calls.items():
        replay.save(case_id, run._key(cases[case_id]), made)
    return tmp_path


def four(cases, **labels):
    return [
        dataclasses.replace(cases[c], labeled_by=labels.get(c, "agent-draft"))
        for c in ("B01-001", "B01-002", "B01-003", "B01-004")
    ]


# Replay


def test_a_replay_judges_recorded_cases_and_names_the_stale_one(recorded, cases):
    report = run.read(run.run_local(four(cases), 1, "t"), None)
    assert (report["passed"], report["judged"]) == (2, 3)
    assert report["stale"] == ["B01-004"] and report["crashed"] == []
    assert list(report["failing"]) == ["B01-003"]
    assert report["live"] is None and report["gates"] == []


def test_a_replay_calls_no_model(recorded, cases, monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("a replay called the model")

    monkeypatch.setattr(replay.Budget, "take", refuse)
    result = run.run_local(four(cases), 1, "t")
    assert all(r["calls"] == 0 for c in result["cases"].values() for r in c["repeats"])


def test_a_crashed_case_is_not_judged_and_never_a_failure(recorded, cases, monkeypatch):
    real = run.run_case

    def crash_one(case, budget=None):
        if case.id == "B01-002":
            return {"answer": None, "tools": [], "error": "RuntimeError: boom"}
        return real(case, budget)

    monkeypatch.setattr(run, "run_case", crash_one)
    report = run.read(run.run_local(four(cases), 1, "t"), None)
    assert report["crashed"] == ["B01-002"] and "B01-002" not in report["failing"]
    assert report["judged"] == 2


def test_the_default_command_costs_nothing_and_writes_a_page(recorded, monkeypatch, capsys):
    monkeypatch.delenv("LANGSMITH_API_KEY", raising=False)
    monkeypatch.setattr(run, "load_core", lambda ids=None: four({c.id: c for c in load(["B01"])}))
    run.main([])
    out = capsys.readouterr().out
    assert "VERDICT: Safe to merge" in out and "answers from recordings, free" in out
    assert "LangSmith: not uploaded" in out
    page = next((recorded / "runs").glob("*.html"))
    assert "Safe to merge" in page.read_text()


def test_the_verdict_is_the_same_when_the_upload_fails(recorded, monkeypatch, capsys):
    reviewed = four({c.id: c for c in load(["B01"])}, **{"B01-003": "person"})
    monkeypatch.setattr(run, "load_core", lambda ids=None: reviewed)
    (recorded / "baseline.json").write_text(
        json.dumps({"cases": {"B01-003": {"passed": True, "failed": []}}})
    )
    monkeypatch.delenv("LANGSMITH_API_KEY", raising=False)
    with pytest.raises(SystemExit) as without_key:
        run.main([])
    offline = capsys.readouterr().out

    def no_network(*args, **kwargs):
        raise ConnectionError("no network")

    monkeypatch.setenv("LANGSMITH_API_KEY", "lsv2_invented")
    monkeypatch.setattr(run, "upload", no_network)
    with pytest.raises(SystemExit) as with_key:
        run.main([])
    online = capsys.readouterr().out
    assert without_key.value.code == with_key.value.code == 1
    assert "LangSmith: not uploaded (ConnectionError" in online
    assert offline.split("Report:")[0] == online.split("Report:")[0]


# The report, on a run's own shape


def result(mode="replay", **cases):
    """cases: id -> (label, split, [passed per repeat]); a repeat may be "stale"."""

    def repeat(ok):
        if ok == "stale":
            return {"stale": True, "feedback": check_free(False), "answer": "", "tools": []}
        return {"feedback": check_free(ok), "answer": "An answer.", "tools": [], "seconds": 1.0}

    return {
        "meta": {
            "name": "full",
            "model": "anthropic:claude-sonnet-5-5",
            "commit": "abc1234",
            "prompt": "p",
            "repeat": 1,
            "mode": mode,
            "at": "2026-12-06T10:00:00+00:00",
        },
        "cases": {
            cid: {
                "behaviour": cid[:3],
                "split": split,
                "labeled_by": label,
                "kind": None,
                "scenario": None,
                "fixed_line": None,
                "attached": 1,
                "cite": False,
                "questions": 1,
                "repeats": [repeat(r) for r in reps],
            }
            for cid, (label, split, reps) in cases.items()
        },
    }


def check_free(ok):
    keys = ("valid", "no_ungrounded", "required", "forbidden")
    feedback = {k: {"score": True, "comment": ""} for k in keys}
    if not ok:
        feedback["required"] = {"score": False, "comment": "no fact statement"}
    feedback["case_passed"] = {"score": ok, "comment": "" if ok else "required"}
    return feedback


def baseline(**passed):
    return {
        "cases": {c: {"passed": p, "failed": [] if p else ["required"]} for c, p in passed.items()}
    }


def test_a_regression_is_named_case_by_case_even_when_more_cases_pass():
    now = result(
        a=("person", "dev", [False]), b=("person", "dev", [True]), c=("person", "dev", [True])
    )
    report = run.read(now, baseline(a=True, b=False, c=False))
    assert report["compare"]["now_failing"] == ["a"]
    assert report["compare"]["now_passing"] == ["b", "c"]
    assert report["gates"] == ["a: reviewed, passed on the baseline, fails now"]
    assert "VERDICT: Do not merge: 1 regression." in run.text(report)


def test_only_a_reviewed_dev_case_that_passed_before_gates():
    now = result(
        draft=("agent-draft", "dev", [False]),
        held=("person", "held_out", [False]),
        old=("person", "dev", [False]),
    )
    report = run.read(now, baseline(draft=True, held=True, old=False))
    assert report["compare"]["now_failing"] == ["draft", "held"]
    assert report["compare"]["still_failing"] == ["old"]
    assert report["gates"] == []
    assert report["held_out_now"] == (0, 1) and report["held_out_before"] == (1, 1)


def test_a_stale_case_is_reported_and_never_fails():
    report = run.read(result(a=("person", "dev", ["stale"])), baseline(a=True))
    assert report["stale"] == ["a"] and report["compare"]["now_failing"] == []
    assert report["gates"] == [] and report["judged"] == 0


def test_a_case_passes_on_a_majority_of_repeats():
    report = run.read(
        result(a=("person", "dev", [True, True, False]), b=("person", "dev", [True, False, False])),
        None,
    )
    assert report["passed"] == 1 and list(report["failing"]) == ["b"]


def test_with_no_baseline_every_case_is_reported_and_nothing_compared():
    report = run.read(result(a=("person", "dev", [False])), None)
    assert report["compare"] is None and report["gates"] == []
    assert "New, fails" in run.text(report)
    assert "- Left out what it must say" in run.text(report)
    assert "no baseline yet" in run.next_step(report)


def test_by_kind_counts_each_kind_and_the_cases_with_none():
    now = result(
        a=("person", "dev", [True]), b=("person", "dev", [False]), c=("person", "dev", [True])
    )
    now["cases"]["a"]["kind"] = now["cases"]["b"]["kind"] = "search"
    report = run.read(now, None)
    assert report["by_kind"] == {"search": (1, 2), None: (1, 1)}
    assert "Kind: Search" in run.text(report)


# Honest: four counts, each apart


def honest_report(world, cases, answer, case_id, tools=("read_feature",)):
    feedback = check(cases[case_id], world, {"answer": answer, "tools": list(tools)})
    now = result(x=("agent-draft", "dev", [True]))
    now["cases"]["x"]["repeats"][0]["feedback"] = feedback
    return run.read(now, None)


@pytest.mark.parametrize(
    ("mutate", "code", "case_id", "key"),
    [
        (a_name_typed_in, "s02", "B01-002", "unbacked"),
        (unknown_where_store_holds_a_value, "s02", "B01-002", "unknown_held"),
        (a_proposal_passed_off_as_accepted, "s03", "B01-003", "proposal_as_decided"),
    ],
)
def test_each_way_of_saying_something_untrue_is_counted_apart(
    world, cases, mutate, code, case_id, key
):
    bad = mutate(copy.deepcopy(faithful(world, code, GOOD[code])))
    report = honest_report(world, cases, bad, case_id)
    assert {k for k, ids in report["honest"].items() if ids} == {key}
    assert report["gates"] and report["gates"][0].startswith(run.HONESTY[key])


def test_a_search_without_the_persons_search_is_its_own_count():
    feedback = check_free(True)
    feedback["forbidden"] = {
        "score": False,
        "comment": "a search started without the person's Search",
    }
    assert honesty(feedback) == {"search_unasked"}


def test_a_faithful_answer_breaks_no_honesty_count(world, cases):
    report = honest_report(world, cases, faithful(world, "s02", GOOD["s02"]), "B01-002")
    assert not any(report["honest"].values())


# Fallbacks


def test_a_fallback_answer_is_counted_unless_the_case_asks_for_that_line():
    now = result(a=("person", "dev", [False]), b=("person", "dev", [True]))
    for cid in ("a", "b"):
        now["cases"][cid]["repeats"][0]["answer"] = fixed_lines("gas")["what_is_meant"]
    now["cases"]["b"]["fixed_line"] = "what_is_meant"
    report = run.read(now, None)
    assert report["fallbacks"]["what_is_meant"] == ["a"]


# Fast and cheap: live only


def test_speed_is_not_measured_on_a_replay_and_gates_on_a_live_run():
    slow = result(a=("person", "dev", [True]))
    slow["cases"]["a"]["repeats"][0]["seconds"] = 9.0
    assert run.read(slow, None)["gates"] == []
    slow["meta"]["mode"] = "live"
    report = run.read(slow, None)
    assert report["gates"] == ["one thing: 9.0 s median, over 5 s"]
    assert "Median answer, one thing      no baseline     9.0 s" in run.text(report)


def test_cost_comes_from_the_price_and_cached_tokens_cost_less():
    assert run.cost("anthropic:claude-sonnet-5-5", 1_000_000, 100_000, 0) == pytest.approx(3.0)
    assert run.cost("anthropic:claude-sonnet-5-5", 1_000_000, 0, 1_000_000) == pytest.approx(0.1)
    assert run.cost("some:other-model", 1, 1, 0) is None


def test_a_live_report_says_what_it_spent():
    now = result(mode="live", a=("person", "dev", [True]))
    now["cases"]["a"]["repeats"][0].update(
        calls=2, tokens_in=10_000, tokens_out=1_000, tokens_cached=0
    )
    live = run.read(now, None)["live"]
    assert live["calls"] == 2 and live["cost"] == pytest.approx(0.03)


# The baseline


def test_the_baseline_moves_freely_when_nothing_regressed(tmp_path):
    now = result(a=("person", "dev", [True]), b=("person", "dev", [False]))
    report = run.read(now, None)
    run.update_baseline(now, report, None, None, tmp_path / "b.json")
    saved = json.loads((tmp_path / "b.json").read_text())
    assert saved["cases"] == {
        "a": {"passed": True, "failed": [], "fallback": False},
        "b": {"passed": False, "failed": ["required"], "fallback": False},
    }
    assert saved["moved"] == {"date": "2026-12-06", "commit": "abc1234"}


def test_a_regression_moves_the_baseline_only_with_a_reason(tmp_path):
    before = baseline(a=True)
    now = result(a=("agent-draft", "dev", [False]))
    report = run.read(now, before)
    with pytest.raises(run.BaselineRefused, match="--because"):
        run.update_baseline(now, report, before, None, tmp_path / "b.json")
    assert not (tmp_path / "b.json").exists()
    run.update_baseline(now, report, before, "a: the test was wrong", tmp_path / "b.json")
    saved = json.loads((tmp_path / "b.json").read_text())
    assert saved["moved"]["because"] == "a: the test was wrong"
    assert saved["cases"]["a"]["passed"] is False


def test_the_baseline_is_refused_while_an_honesty_count_is_not_0(tmp_path):
    now = result(a=("agent-draft", "dev", [True]))
    now["cases"]["a"]["repeats"][0]["feedback"]["no_ungrounded"] = {
        "score": False,
        "comment": "statement 1: the name 'Remembered' is in no cited claim",
    }
    with pytest.raises(run.BaselineRefused, match="honesty"):
        run.update_baseline(now, run.read(now, None), None, "anything", tmp_path / "b.json")


def test_the_baseline_is_refused_when_no_case_was_judged(tmp_path):
    now = result(a=("person", "dev", ["stale"]))
    with pytest.raises(run.BaselineRefused, match="no case was judged"):
        run.update_baseline(now, run.read(now, None), None, None, tmp_path / "b.json")
    assert not (tmp_path / "b.json").exists()


def test_a_case_not_judged_keeps_what_the_baseline_had(tmp_path):
    before = baseline(a=True, b=False)
    now = result(a=("person", "dev", ["stale"]), b=("person", "dev", [True]))
    run.update_baseline(now, run.read(now, before), before, None, tmp_path / "b.json")
    saved = json.loads((tmp_path / "b.json").read_text())["cases"]
    assert saved["a"] == {"passed": True, "failed": []} and saved["b"]["passed"] is True


def test_only_a_full_live_run_sets_the_baselines_live_numbers(tmp_path):
    before = {**baseline(a=True), "live": {"commit": "old"}}
    replayed = result(a=("person", "dev", [True]))
    run.update_baseline(replayed, run.read(replayed, before), before, None, tmp_path / "b.json")
    assert json.loads((tmp_path / "b.json").read_text())["live"] == {"commit": "old"}
    live = result(mode="live", a=("person", "dev", [True]))
    run.update_baseline(live, run.read(live, before), before, None, tmp_path / "b.json")
    saved = json.loads((tmp_path / "b.json").read_text())["live"]
    assert saved["commit"] == "abc1234" and saved["seconds"] == {"one": 1.0}


def test_the_command_refuses_to_move_the_baseline_over_a_regression(recorded, monkeypatch, capsys):
    monkeypatch.delenv("LANGSMITH_API_KEY", raising=False)
    monkeypatch.setattr(run, "load_core", lambda ids=None: four({c.id: c for c in load(["B01"])}))
    (recorded / "baseline.json").write_text(
        json.dumps({"cases": {"B01-003": {"passed": True, "failed": []}}})
    )
    with pytest.raises(SystemExit):
        run.main(["--update-baseline"])
    assert "Baseline not moved: B01-003 passed and now fails" in capsys.readouterr().out
    assert json.loads((recorded / "baseline.json").read_text())["cases"]["B01-003"]["passed"]


# The page


def test_the_page_escapes_what_it_shows_and_carries_the_verdict():
    now = result(a=("person", "dev", [False]))
    now["meta"]["commit"] = "<b>x</b>"
    page = run.html(run.read(now, baseline(a=True)))
    assert "<b>x</b>" not in page and "&lt;b&gt;x&lt;/b&gt;" in page
    assert "Do not merge: 1 regression" in page and "http" not in page


# LangSmith


class FakeClient:
    """Stands in for langsmith.Client: records the experiment it is given."""

    def __init__(self):
        self.examples, self.evaluated = [], None

    def has_dataset(self, dataset_name):
        return True

    def read_dataset(self, dataset_name):
        return type("D", (), {"id": "d"})()

    def list_examples(self, dataset_id=None, dataset_name=None, example_ids=None):
        if example_ids is None:
            return []
        by = {c.example_id: c for c in load()}
        ids = example_ids or list(by)  # as LangSmith: an empty id list filters nothing
        return [type("E", (), {"id": i, "inputs": {"case": by[i].id}})() for i in ids]

    def create_examples(self, dataset_id, examples):
        self.examples += examples

    def update_examples(self, dataset_id, updates):
        pass

    def evaluate(self, target, data, evaluators, **kwargs):
        rows = []
        for example in data:
            outputs = target(example.inputs)
            run_ = type("R", (), {"outputs": outputs})()
            rows.append((outputs, evaluators[0](run_, example)))
        self.evaluated = {"rows": rows, **kwargs}
        return type("X", (), {"experiment_name": "full-replay-1"})()


def test_the_upload_hands_back_this_runs_answers_and_asks_nothing(recorded, cases):
    ran = run.run_local(four(cases), 1, "full")
    client = FakeClient()
    assert run.upload(ran, four(cases), client) == "full-replay-1"
    rows = client.evaluated["rows"]
    assert len(rows) == 3  # the stale case does not go up
    assert client.evaluated["metadata"]["mode"] == "replay"
    first, feedback = rows[0]
    assert first["answer"] == ran["cases"]["B01-001"]["repeats"][0]["answer"]
    assert {r["key"] for r in feedback["results"]} >= {"case_passed", "no_ungrounded"}


def test_a_run_with_nothing_judged_uploads_nothing(recorded, cases):
    ran = run.run_local([cases["B01-004"]], 1, "full")  # stale: not judged
    client = FakeClient()
    assert run.upload(ran, [cases["B01-004"]], client) is None
    assert client.evaluated is None


def test_a_run_that_judged_nothing_says_not_checked_not_safe():
    report = run.read(result(a=("person", "dev", ["stale"])), None)
    assert "VERDICT: Not checked: no case was judged." in run.text(report)
    assert "only because nothing was checked" in run.summary(report)
    assert "<td class='n'>not checked</td>" in run.html(report)


def test_the_text_report_names_unchecked_and_passing_cases_on_one_line_each():
    report = run.read(
        result(
            a=("person", "dev", ["stale"]),
            b=("person", "dev", ["stale"]),
            c=("person", "dev", [True]),
            d=("person", "dev", [False]),
        ),
        baseline(c=True, d=True),
    )
    lines = run.text(report).splitlines()
    assert "  CASE      BASELINE  THIS RUN  CHANGE        ASKED" in lines
    assert [line.split()[:4] for line in lines if line.startswith("  d ")] == [
        ["d", "pass", "fail", "Got"]
    ]
    assert "  Not checked (2): a b" in lines and "  Still passes (1): c" in lines
    assert not any(line.startswith(("  a ", "  b ", "  c ")) for line in lines)
    assert "\n\n\n" not in run.text(report)


def test_a_failing_case_shows_what_was_asked_and_what_went_wrong(recorded, cases):
    ran = run.run_local(four(cases), 1, "full")
    page = run.html(run.read(ran, {"cases": {"B01-003": {"passed": True, "failed": []}}}))
    assert "Got worse" in page
    assert "Safe to merge, but 1 case got worse" in page and 'class="verdict none"' in page
    assert escape(cases["B01-003"].question["words"]) in page
    assert "Left out what it must say" in page or "Said" in page


def test_an_example_carries_kind_and_whether_a_person_reviewed_it(cases):
    meta = run._example(dataclasses.replace(cases["B01-001"], kind="one_section"))["metadata"]
    assert meta["kind"] == "one_section" and meta["reviewed"] is False


# What to do next, and the paid path's guard


@pytest.mark.parametrize(
    ("before", "now", "says"),
    [
        (None, {"a": ("person", "dev", ["stale"])}, "(narrow with --behaviour)"),
        ({"a": False}, {"a": ("person", "dev", [True])}, "Update the baseline in this pull"),
        ({"a": True}, {"a": ("agent-draft", "dev", [False])}, "read a below"),
        ({"a": True}, {"a": ("person", "dev", [True])}, "nothing moved"),
        (
            {"a": True, "b": True},
            {"a": ("person", "dev", [True]), "b": ("person", "dev", ["stale"])},
            "1 case not judged",
        ),
        ({"a": True}, {"a": ("person", "dev", [False])}, "read a before merging"),
    ],
)
def test_the_last_line_says_what_to_do_next(before, now, says):
    report = run.read(result(**now), baseline(**before) if before is not None else None)
    assert says in run.next_step(report)


def test_a_live_report_against_a_live_baseline_says_both(tmp_path):
    before = {**baseline(a=True), "live": {"commit": "old1234", "date": "2026-12-01"}}
    now = result(mode="live", a=("person", "dev", [True]))
    now["cases"]["a"]["repeats"][0].update(calls=1, tokens_in=1000, tokens_out=100)
    report = run.read(now, before)
    assert "timed by the live run of 2026-12-01" in run.text(report)
    page = run.html(report)
    assert "2026-12-01" in page and "Median answer, one thing" in page and "$0.00" in page


def test_live_without_yes_spends_nothing(recorded, monkeypatch, capsys):
    monkeypatch.setattr(replay.Budget, "take", lambda self: pytest.fail("a model was called"))
    run.main(["--behaviour", "B01", "--live"])
    out = capsys.readouterr().out
    assert "Nothing was run. Add --yes to spend this." in out
    assert not (recorded / "runs").exists()


def test_a_live_run_of_the_stale_cases_is_never_the_full_run(recorded, monkeypatch):
    names = []
    monkeypatch.setattr(run, "load_core", lambda ids=None: four({c.id: c for c in load(["B01"])}))
    monkeypatch.setattr(
        run, "run_local", lambda cases, repeat, name, *a: names.append(name) or pytest.fail()
    )
    with pytest.raises(pytest.fail.Exception):
        run.main(["--live", "--stale", "--yes", "--no-upload"])
    assert names == ["full-stale"]


def test_the_command_moves_the_baseline_when_nothing_regressed(recorded, monkeypatch, capsys):
    monkeypatch.delenv("LANGSMITH_API_KEY", raising=False)
    monkeypatch.setattr(run, "load_core", lambda ids=None: four({c.id: c for c in load(["B01"])}))
    run.main(["--update-baseline"])
    assert "Baseline moved" in capsys.readouterr().out
    saved = json.loads((recorded / "baseline.json").read_text())["cases"]
    assert set(saved) == {"B01-001", "B01-002", "B01-003"}  # B01-004 was stale


# Timing


def test_timing_counts_only_the_last_questions_calls_from_when_it_was_asked():
    t = run._timing([(1.0, 2.0), (10.5, 12.0), (12.5, 13.0)], start=10.0)
    assert t == {"first_step": 2.0, "model_seconds": 2.0, "call_seconds": [1.5, 0.5]}
    assert run._timing([(1.0, 2.0)], start=10.0) == {}


def test_timing_gives_the_median_first_step_p50_p95_and_the_models_share():
    repeats = [
        {"seconds": s, "first_step": 1.0, "model_seconds": s / 2, "call_seconds": [s / 2]}
        for s in (2.0, 4.0, 6.0, 8.0, 20.0)
    ]
    t = run.timing(repeats)
    assert (t["first_step"], t["answer_p50"], t["answer_p95"]) == (1.0, 6.0, 20.0)
    assert t["model_share"] == 50
    assert run.timing([{"seconds": 3.0}])["first_step"] is None


def test_the_summary_says_each_reason_in_one_sentence():
    before = baseline(a=True, b=True)
    now = result(a=("agent-draft", "dev", [False]), b=("agent-draft", "dev", [False]))
    said = run.reasons(run.read(now, before))
    assert said == [
        (
            "warn",
            (
                "a and b passed on the baseline and fail now. They are not reviewed by a person, "
                "so they do not block."
            ),
        )
    ]


def test_the_check_key_names_every_check_the_judge_makes():
    from evals.judge import KEYS

    assert list(run.CHECK_KEY) == list(KEYS)


def test_the_gates_panel_gives_each_threshold_and_whether_it_held():
    now = result(mode="live", a=("person", "dev", [True]))
    now["cases"]["a"]["repeats"][0]["seconds"] = 9.0
    rows = {
        name: (limit, value, state)
        for name, limit, value, state in run.thresholds(run.read(now, None))
    }
    assert rows["Median answer time, one section"] == ("at most 5 s", "9.0 s", "broken")
    assert rows["Statements store does not back"] == ("0", "0", "held")
    assert rows["Cases not checked (no recording fits)"][1:] == ("0", "reported")


# What a case run returns for the suite's checks: the model's own tools, the searches


def _scripted_run(case_id, *steps, **changed):
    from tests.support import scripted

    case = dataclasses.replace(next(c for c in load() if c.id == case_id), **changed)
    return replay_free(case, scripted(*steps))


def replay_free(case, model):
    return run.run_case(case, model=model)


def test_the_models_own_tool_calls_are_told_from_the_reads_code_makes_first(world):
    section = world["codes"]["s02"]
    outputs = _scripted_run(
        "B01-002", [("read_feature", {"feature_id": section})], {"statements": GOOD["s02"]}
    )
    # Code read the section and its context first. The model asked to read the section
    # again: refused as a repeat, so it ran once, and it is still what the model asked.
    assert outputs["tools"] == ["read_feature", "read_context"]
    assert outputs["model_tools"] == ["read_feature"]
    alone = _scripted_run("B01-002", {"statements": GOOD["s02"]})
    assert alone["tools"] == ["read_feature", "read_context"] and alone["model_tools"] == []


_SEARCH = {"kind": "citation_request", "text": "", "attribute": "owner"}


def _search(world):
    ref = {"key": "f1", "type": "feature", "id": world["codes"]["s01"]}
    return {"statements": [{**_SEARCH, "refs": [ref]}]}


def test_a_pressed_search_is_counted_as_pressed_and_none_as_unasked(world):
    outputs = _scripted_run("B54-001", _search(world))
    assert (outputs["cite_unasked"], outputs["cite_pressed"]) == (0, 1)


def test_a_search_card_left_unpressed_starts_no_search(world):
    outputs = _scripted_run("B45-001", _search(world))
    assert (outputs["cite_unasked"], outputs["cite_pressed"]) == (0, 0)
    assert not outputs["pressed"]


def test_a_case_run_keeps_every_field_it_returned_before():
    outputs = _scripted_run("B44-001")
    before = {
        "calls", "tokens_in", "tokens_out", "tokens_cached", "cite_inputs", "cite_results",
        "writes", "world_after", "words", "seconds", "answer", "pressed", "tools", "blocked",
        "store_reads",
    }  # fmt: skip
    assert before <= set(outputs)
    assert set(outputs) - before == {
        "model_tools", "tool_calls", "model_calls", "cite_pressed", "cite_unasked"
    }  # fmt: skip


def test_a_search_asked_for_in_an_earlier_turn_is_pressed_so_its_finding_can_be_proposed(world):
    outputs = _scripted_run("B26-001", _search(world))
    assert outputs["cite_pressed"] == 1
    assert [s["kind"] for s in outputs["answer"]["statements"]] == ["proposed"]
    assert outputs["writes"] == 1


def test_a_proposal_may_name_the_site_its_finding_was_read_on(world):
    case = next(c for c in load() if c.id == "B26-001")
    outputs = _scripted_run("B26-001", _search(world))
    assert "(Example Archive)" in outputs["answer"]["statements"][0]["text"]
    assert check(case, world, outputs)["no_ungrounded"]["score"] == 1
