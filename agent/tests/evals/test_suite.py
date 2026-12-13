"""The eval suite's launcher: offline, no `.env`, and the only way in.

Each test starts the launcher as a person does, as its own process, on a small test file.
"""

import os
import subprocess
import sys
from pathlib import Path

import pytest

from evals import replay
from evals.cases import load
from evals.run import run_case
from tests.support import recording, scripted

AGENT = Path(__file__).parents[2]


def launch(tmp_path: Path, *args: str, module: str = "evals.suite") -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if not k.startswith(("DEEPEVAL_", "STUDIO_EVALS_"))}
    env |= {"PYTHONPATH": str(AGENT), "DEEPEVAL_CACHE_FOLDER": str(tmp_path / "deepeval")}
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
