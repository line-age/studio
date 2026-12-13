"""Run the eval suite through DeepEval, offline: `uv run python -m evals.suite`.

    uv run python -m evals.suite                    every test in evals/suite
    uv run python -m evals.suite <file or folder>   those tests
    ... -- <options>                                passed on to `deepeval test run`

Use this, never `deepeval test run` or `pytest` directly. DeepEval reads `.env` files
when it is imported, sends usage data unless told not to, and wraps up a run after pytest
has returned. So this sets its switches before importing it, and holds one guard around
every process of the run (evals/suite/guard.py): a connection to anything but this
machine's own sockets is refused, named, and fails the run.
"""

import os
import sys
import tempfile
from pathlib import Path

from evals.suite import guard

HERE = Path(__file__).parent
# Set by this launcher and read by the suite's conftest, which refuses to run without it.
LAUNCHED = "STUDIO_EVALS_LAUNCHED"


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    split = args.index("--") if "--" in args else len(args)
    targets, passed_on = args[:split], args[split + 1 :]
    os.environ["DEEPEVAL_DISABLE_DOTENV"] = "1"
    os.environ["DEEPEVAL_TELEMETRY_OPT_OUT"] = "1"
    os.environ["AGENT_TRACING"] = "false"
    os.environ[LAUNCHED] = "1"
    with tempfile.TemporaryDirectory() as folder:
        os.environ[guard.REFUSED] = str(Path(folder) / "refused")
        guard.install()
        # main is where the commands are attached to the app; cli.app alone has none.
        from deepeval.cli.main import app  # pyright: ignore[reportPrivateImportUsage]

        run = ["test", "run", *(targets or [str(HERE)]), "-p", "evals.suite.guard", *passed_on]
        try:
            app(run, standalone_mode=False)
            code = 0
        except SystemExit as stop:
            code = stop.code if isinstance(stop.code, int) else 1
        refused = guard.refused()
    if refused:
        print(f"Not offline: this run tried to reach {', '.join(refused)}.")
        return 1
    return code


if __name__ == "__main__":
    sys.exit(main())
