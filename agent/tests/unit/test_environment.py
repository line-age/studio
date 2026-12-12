"""DeepEval is installed for the evals; the offline tests must not feel it."""

import os
import subprocess
import sys


def test_a_plain_pytest_run_does_not_load_deepevals_plugin(request):
    plugins = request.config.pluginmanager
    assert plugins.is_blocked("deepeval")
    assert plugins.get_plugin("deepeval") is None


def test_deepeval_does_not_read_a_dotenv_file_in_these_tests(tmp_path):
    (tmp_path / ".env").write_text("PLANTED_FOR_THE_TEST=leaked\n")
    env = {k: v for k, v in os.environ.items() if k != "PLANTED_FOR_THE_TEST"}
    seen = subprocess.run(
        [
            sys.executable,
            "-c",
            "import deepeval, os; print(os.environ.get('PLANTED_FOR_THE_TEST'))",
        ],
        cwd=tmp_path,
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    assert seen.stdout.strip() == "None"


def test_deepeval_telemetry_is_off_in_these_tests():
    assert os.environ.get("DEEPEVAL_TELEMETRY_OPT_OUT") == "1"
