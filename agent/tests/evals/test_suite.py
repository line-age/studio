"""The eval suite's launcher: offline, no `.env`, and the only way in.

Each test starts the launcher as a person does, as its own process, on a small test file.
"""

import os
import subprocess
import sys
from pathlib import Path

import pytest

from evals import replay
from evals.ask import run_case
from evals.cases import load
from tests.support import recording, scripted

AGENT = Path(__file__).parents[2]


def launch(
    tmp_path: Path, *args: str, module: str = "evals.suite", extra: dict[str, str] | None = None
) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if not k.startswith(("DEEPEVAL_", "STUDIO_EVALS_"))}
    env |= {"PYTHONPATH": str(AGENT), "DEEPEVAL_CACHE_FOLDER": str(tmp_path / "deepeval")}
    env |= extra or {}
    command = [sys.executable, "-m", module, *args]
    return subprocess.run(command, cwd=AGENT, env=env, capture_output=True, text=True, check=False)


def a_test(tmp_path: Path, body: str) -> str:
    path = tmp_path / "test_planted.py"
    path.write_text(body)
    return str(path)


def test_a_passing_file_ends_the_run_with_zero(tmp_path):
    done = launch(tmp_path, a_test(tmp_path, "def test_nothing():\n    assert True\n"))
    assert done.returncode == 0, done.stdout + done.stderr


def test_a_failing_test_ends_the_run_with_its_code(tmp_path):
    done = launch(tmp_path, a_test(tmp_path, "def test_no():\n    assert False\n"))
    assert done.returncode == 1


def test_a_connection_is_refused_named_and_fails_the_run(tmp_path):
    body = (
        "import socket\n\n"
        "def test_reaches_out():\n"
        "    try:\n"
        "        socket.create_connection(('192.0.2.1', 9), timeout=1)\n"
        "    except OSError:\n"
        "        pass\n"
    )
    done = launch(tmp_path, a_test(tmp_path, body))
    assert done.returncode == 1
    assert "Not offline: this run tried to reach 192.0.2.1." in done.stdout


REACHES_OUT = (
    "import socket\n\n"
    "def test_reaches_out():\n"
    "    try:\n"
    "        socket.create_connection(({host!r}, 9), timeout=1)\n"
    "    except OSError:\n"
    "        pass\n"
)


def test_a_connection_from_a_worker_process_fails_the_run_too(tmp_path):
    planted = a_test(tmp_path, REACHES_OUT.format(host="192.0.2.1"))
    done = launch(tmp_path, planted, "--", "-n", "2")
    assert done.returncode == 1
    assert "Not offline: this run tried to reach 192.0.2.1." in done.stdout


def test_a_name_is_refused_before_it_is_looked_up(tmp_path):
    done = launch(tmp_path, a_test(tmp_path, REACHES_OUT.format(host="outside.invalid")))
    assert done.returncode == 1
    assert "Not offline: this run tried to reach outside.invalid." in done.stdout


def test_connect_ex_is_refused_as_connect_is(tmp_path):
    body = (
        "import socket\n\n"
        "def test_reaches_out():\n"
        "    try:\n"
        "        socket.socket().connect_ex(('192.0.2.1', 9))\n"
        "    except OSError:\n"
        "        pass\n"
    )
    done = launch(tmp_path, a_test(tmp_path, body))
    assert done.returncode == 1
    assert "Not offline: this run tried to reach 192.0.2.1." in done.stdout


def test_telemetry_and_dotenv_loading_are_off_in_the_run(tmp_path):
    body = (
        "import os\n\n"
        "def test_switches():\n"
        "    assert os.environ['DEEPEVAL_TELEMETRY_OPT_OUT'] == '1'\n"
        "    assert os.environ['DEEPEVAL_DISABLE_DOTENV'] == '1'\n"
        "    assert os.environ['AGENT_TRACING'] == 'false'\n"
    )
    done = launch(tmp_path, a_test(tmp_path, body))
    assert done.returncode == 0, done.stdout + done.stderr


def test_the_suite_refuses_to_run_without_its_launcher(tmp_path):
    done = launch(tmp_path, "evals/suite", "-p", "no:cacheprovider", module="pytest")
    assert done.returncode == 4
    assert "uv run python -m evals.suite" in done.stdout + done.stderr


def test_the_model_call_cap_still_stops_the_model_beside_deepevals_handler(tmp_path, monkeypatch):
    from deepeval.integrations.langchain import CallbackHandler

    monkeypatch.setattr(replay, "RECORDED", tmp_path / "recorded")
    case = next(c for c in load(["B01"]) if c.id == "B01-001")
    model, spent = recording({}), replay.Budget(cap=0)
    run_case(case, spent, model=model, callbacks=[CallbackHandler()])
    assert model.sent == [] and spent.used == 0


@pytest.mark.parametrize("given", ["model", "recording"])
def test_a_case_is_answered_by_a_given_model_or_else_its_recording(tmp_path, monkeypatch, given):
    monkeypatch.setattr(replay, "RECORDED", tmp_path / "recorded")
    case = next(c for c in load(["B44"]) if c.id == "B44-001")
    outputs = run_case(case, model=scripted() if given == "model" else None)
    assert bool(outputs.get("stale")) == (given == "recording")
    assert (outputs["answer"] is not None) == (given == "model")


# The command: which cases it asks, what it makes of the records, and its exit code -------

NO_OWNER = {
    "statements": [
        {
            "kind": "unknown",
            "text": "No source says who owns this section.",
            "refs": [{"key": "f1", "type": "feature", "id": "s01"}],
            "attribute": "owner",
        }
    ]
}


def record(tmp_path: Path, monkeypatch, case_id: str, *steps) -> None:
    """A recording of the case in the test's folder, made free with a scripted model."""
    from evals.world import load_world

    monkeypatch.setattr(replay, "RECORDED", tmp_path / "recorded")
    case = next(c for c in load() if c.id == case_id)
    codes = load_world(case.world)["codes"]
    for step in steps:
        for statement in step.get("statements", []) if isinstance(step, dict) else []:
            for ref in statement["refs"]:
                ref["id"] = codes.get(ref["id"], ref["id"])
    outputs = run_case(case, replay.Budget(), model=scripted(*steps))
    assert outputs.get("answer"), outputs


def saved_run(tmp_path: Path) -> dict:
    import json

    [path] = (tmp_path / "runs").glob("*.json")
    return json.loads(path.read_text())


def suite(tmp_path: Path, *args: str) -> subprocess.CompletedProcess:
    folders = ["--recorded", str(tmp_path / "recorded"), "--runs", str(tmp_path / "runs")]
    return launch(tmp_path, *folders, *args)


def test_a_free_run_judges_the_recorded_cases_and_names_the_stale_one(tmp_path, monkeypatch):
    import copy

    record(tmp_path, monkeypatch, "B48-001")
    record(tmp_path, monkeypatch, "B01-001", copy.deepcopy(NO_OWNER))
    record(tmp_path, monkeypatch, "B49-001")
    done = suite(
        tmp_path, "--case", "B48-001", "--case", "B01-001", "--case", "B49-001", "--case", "B01-002"
    )
    assert done.returncode == 0, done.stdout + done.stderr
    assert "Not offline" not in done.stdout
    assert "Not checked (1): B01-002" in done.stdout
    assert "no recording fits this code" in done.stdout
    cases = saved_run(tmp_path)["cases"]
    assert {cid: [r["stale"] for r in c["repeats"]] for cid, c in cases.items()} == {
        "B48-001": [False],
        "B01-001": [False],
        "B49-001": [False],  # two questions on one thread: one test, one record
        "B01-002": [True],
    }
    judged = [cid for cid, c in cases.items() if not c["repeats"][0]["stale"]]
    assert all(cases[cid]["repeats"][0]["feedback"]["case_passed"]["score"] for cid in judged)
    assert cases["B01-001"]["repeats"][0]["metrics"]["judge_checks"] == {
        "score": True,
        "comment": "",
    }
    # The same verdicts as the old runner gives on the same recordings.
    from evals import run

    old = run.run_local([c for c in load() if c.id in cases], 1, "old")["cases"]
    for cid, case in cases.items():
        assert case["repeats"][0]["feedback"] == old[cid]["repeats"][0]["feedback"], cid
        assert case["repeats"][0]["stale"] == old[cid]["repeats"][0]["stale"]


def test_a_case_that_crashed_is_recorded_as_crashed_and_read_as_not_judged(command, tmp_path):
    from evals.gates import read
    from evals.judge import check
    from evals.suite import records
    from evals.suite.metrics import verdicts
    from evals.world import load_world

    case = next(c for c in load() if c.id == "B48-001")
    outputs = {"answer": None, "tools": [], "error": "RuntimeError: boom"}
    feedback = check(case, load_world(case.world), outputs)
    crashed = records.of(case, outputs, feedback, verdicts(case, outputs, feedback))
    assert crashed["crashed"] == "RuntimeError: boom" and not crashed["stale"]
    run, _, state = command
    state["writes"] = {"B48-001.0.json": crashed}
    assert run("--case", "B48-001") == 0
    report = read(saved_run(tmp_path), None)
    assert report["crashed"] == ["B48-001"] and "B48-001" not in report["failing"]


@pytest.fixture
def command(tmp_path, monkeypatch):
    """The command in this process, with DeepEval's run replaced: `ran` holds what each
    run was asked, and `writes` what the tests would have written."""
    import json

    from evals import replay
    from evals.suite import __main__ as main_module
    from evals.suite import records, select

    monkeypatch.setattr(replay, "RECORDED", tmp_path / "recorded")
    monkeypatch.setattr(os, "environ", dict(os.environ))
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **k: False)
    ran: list[dict] = []
    state = {"writes": {}, "code": 0, "refused": []}

    def fake(targets, passed_on):
        ran.append({k: os.environ.get(k) for k in (select.CASES, select.REPEAT, select.LIVE)})
        for name, body in state["writes"].items():
            (Path(os.environ[records.FOLDER]) / name).write_text(json.dumps(body))
        return state["code"], state["refused"]

    monkeypatch.setattr(main_module, "_deepeval", fake)

    def run(*args: str) -> int:
        return main_module.main([*args, "--runs", str(tmp_path / "runs")])

    return run, ran, state


def a_record(passed: bool = True, stale: bool = False, **feedback) -> dict:
    ok = {"score": True, "comment": ""}
    keys = ("valid", "no_ungrounded", "unknown_kept", "required", "forbidden", "tools_ok")
    found = {k: ok for k in keys} | feedback
    found["case_passed"] = {"score": passed, "comment": ""}
    return {"stale": stale, "crashed": None, "feedback": found, "answer": "", "tools": [], "calls": 0,
            "tokens_in": 0, "tokens_out": 0, "tokens_cached": 0, "blocked": [], "seconds": None}  # fmt: skip


def test_narrowing_to_a_scenario_asks_exactly_its_cases(command):
    run, ran, state = command
    wanted = sorted(c.id for c in load() if c.scenario == 20)
    state["writes"] = {f"{cid}.0.json": a_record() for cid in wanted}
    assert run("--scenario", "20") == 0
    assert sorted(ran[0]["STUDIO_EVALS_CASES"].split(",")) == wanted == ["B48-001", "B48-002"]
    assert ran[0]["STUDIO_EVALS_LIVE"] is None


def test_a_failing_draft_case_leaves_the_code_at_zero_and_an_untrue_answer_makes_it_one(command):
    run, _, state = command
    state["writes"] = {"B48-001.0.json": a_record(passed=False)}
    assert run("--case", "B48-001") == 0
    untrue = {"score": False, "comment": "rests on no claim or link"}
    state["writes"] = {"B48-001.0.json": a_record(passed=False, no_ungrounded=untrue)}
    assert run("--case", "B48-001") == 1


def test_deepevals_own_failures_do_not_decide_the_code(command):
    run, _, state = command
    state["code"], state["writes"] = 1, {"B48-001.0.json": a_record()}
    assert run("--case", "B48-001") == 0


def test_a_case_the_suite_wrote_no_record_for_fails_the_run_loudly(command):
    run, _, _ = command
    with pytest.raises(FileNotFoundError, match="no record for B48-001"):
        run("--case", "B48-001")


def test_a_run_that_broke_is_not_read_as_nothing_judged(command, capsys):
    run, _, state = command
    state["code"] = 3
    assert run("--case", "B48-001") == 3
    assert "The run broke" in capsys.readouterr().out


def test_two_passes_of_three_pass_the_case_and_one_stale_repeat_leaves_it_not_judged(
    command, tmp_path
):
    run, ran, state = command
    marks = [a_record(), a_record(passed=False), a_record()]
    state["writes"] = {f"B48-001.{n}.json": mark for n, mark in enumerate(marks)}
    assert run("--case", "B48-001", "--repeat", "3") == 0
    assert ran[0]["STUDIO_EVALS_REPEAT"] == "3"
    from evals.gates import judged, passed

    case = saved_run(tmp_path)["cases"]["B48-001"]
    assert judged(case) and passed(case)
    for path in (tmp_path / "runs").glob("*.json"):
        path.unlink()
    state["writes"]["B48-001.1.json"] = a_record(stale=True)
    run("--case", "B48-001", "--repeat", "3")
    assert not judged(saved_run(tmp_path)["cases"]["B48-001"])


def test_a_refused_connection_fails_the_run_whatever_was_judged(command, capsys):
    run, _, state = command
    state["refused"], state["writes"] = ["outside.invalid"], {"B48-001.0.json": a_record()}
    assert run("--case", "B48-001") == 1
    assert "Not offline: this run tried to reach outside.invalid." in capsys.readouterr().out


def test_a_live_run_without_yes_says_what_it_would_ask_and_runs_nothing(command, capsys):
    run, ran, _ = command
    assert run("--live", "--scenario", "20") == 0
    said = capsys.readouterr().out
    assert "Live: 2 cases, 2 questions, about 2 model calls (stops at 60)" in said
    assert "Nothing was run. Add --yes to spend this." in said
    assert ran == []


def test_a_live_run_over_fifty_questions_is_refused_before_anything_runs(command, capsys):
    run, ran, _ = command
    assert run("--live", "--yes") == 2
    assert "More than 50 questions in one live run: narrow it." in capsys.readouterr().out
    assert ran == []


def test_a_live_run_with_yes_opens_the_models_host_only_and_is_one_process(command, capsys):
    from evals.suite import guard

    run, ran, state = command
    for option in (["-n", "2"], ["--num-processes", "2"], ["--dist=load"], ["--repeat", "2"]):
        assert run("--live", "--yes", "--scenario", "20", "--", *option) == 2
        assert "A live run is one process" in capsys.readouterr().out and ran == []
    os.environ["PYTEST_ADDOPTS"] = "-n 2"
    state["writes"] = {f"{cid}.0.json": a_record() for cid in ("B48-001", "B48-002")}
    assert run("--live", "--yes", "--scenario", "20") == 0
    assert ran[0]["STUDIO_EVALS_LIVE"] == "1"
    assert os.environ[guard.ALLOWED] == "api.anthropic.com"
    assert "PYTEST_ADDOPTS" not in os.environ


@pytest.mark.parametrize(
    ("option", "worker", "stops"), [(None, False, False), (2, False, True), (None, True, True)]
)
def test_a_live_suite_refuses_to_start_with_workers(monkeypatch, option, worker, stops):
    from types import SimpleNamespace

    from evals.suite import conftest

    monkeypatch.setenv("STUDIO_EVALS_LAUNCHED", str(os.getpid()))
    monkeypatch.setenv("STUDIO_EVALS_LIVE", "1")
    monkeypatch.delenv("PYTEST_XDIST_WORKER", raising=False)
    if worker:
        monkeypatch.setenv("PYTEST_XDIST_WORKER", "gw0")
    session = SimpleNamespace(config=SimpleNamespace(getoption=lambda name, default: option))
    if not stops:
        return conftest.pytest_sessionstart(session)  # pyright: ignore[reportArgumentType] - a stand-in
    with pytest.raises(pytest.exit.Exception, match="A live run is one process"):
        conftest.pytest_sessionstart(session)  # pyright: ignore[reportArgumentType] - a stand-in
    return None


def test_a_launched_mark_left_in_the_shell_starts_nothing(tmp_path):
    done = launch(
        tmp_path, "evals/suite", "-p", "no:cacheprovider", module="pytest",
        extra={"STUDIO_EVALS_LAUNCHED": "1", "STUDIO_EVALS_LIVE": "1"},
    )  # fmt: skip
    assert done.returncode == 4
    assert "uv run python -m evals.suite" in done.stdout + done.stderr


def test_a_paid_mode_is_never_taken_from_the_shell(command):
    run, ran, state = command
    os.environ["STUDIO_EVALS_LIVE"] = "1"
    os.environ["STUDIO_EVALS_ALLOWED"] = "outside.invalid"
    state["writes"] = {"B48-001.0.json": a_record()}
    assert run("--case", "B48-001") == 0
    assert ran[0]["STUDIO_EVALS_LIVE"] is None and "STUDIO_EVALS_ALLOWED" not in os.environ


@pytest.mark.parametrize(
    ("args", "said"),
    [
        (["--case", "B99-999"], "no case B99-999."),
        (["--yes"], "--yes and --stale go with --live."),
        (["--repeat", "0"], "--repeat is 1 or more."),
        (["--scenario", "37"], "No case fits: nothing was run."),
    ],
)
def test_a_run_that_asks_for_nothing_real_says_so_and_runs_nothing(command, capsys, args, said):
    run, ran, _ = command
    assert run(*args) == 2
    assert said in capsys.readouterr().out and ran == []


def test_an_allowed_host_is_let_through_and_every_other_is_still_refused(tmp_path, monkeypatch):
    import socket

    from evals.suite import guard

    monkeypatch.setenv(guard.REFUSED, str(tmp_path / "refused"))
    monkeypatch.setenv(guard.ALLOWED, "model.invalid")
    looked_up = [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("192.0.2.7", 443))]
    monkeypatch.setattr(
        guard, "_real", (lambda *a: "connected", guard._real[1], lambda *a, **k: looked_up)
    )
    monkeypatch.setattr(guard, "_open", set())
    assert guard._getaddrinfo("model.invalid", 443) == looked_up
    sock = socket.socket()
    try:
        assert guard._connect(sock, ("192.0.2.7", 443)) == "connected"
        with pytest.raises(ConnectionRefusedError):
            guard._connect(sock, ("192.0.2.8", 443))
        with pytest.raises(socket.gaierror):
            guard._getaddrinfo("outside.invalid", 443)
    finally:
        sock.close()
    assert guard.refused() == ["192.0.2.8", "outside.invalid"]
