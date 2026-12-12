"""Run the eval suite through DeepEval, offline: `uv run python -m evals.suite`.

    uv run python -m evals.suite                    every test in evals/suite
    uv run python -m evals.suite <file or folder>   those tests
    ... -- <options>                                passed on to `deepeval test run`

Use this, never `deepeval test run` or `pytest` directly. DeepEval reads `.env` files
when it is imported, sends usage data unless told not to, and wraps up a run after pytest
has returned. So this sets its switches before importing it, and holds one guard around
the whole process: a connection to anything but this machine's own sockets is refused,
named, and fails the run.
"""

import os
import socket
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch

HERE = Path(__file__).parent
# Set by this launcher and read by the suite's conftest, which refuses to run without it.
LAUNCHED = "STUDIO_EVALS_LAUNCHED"


@contextmanager
def offline(refused: list[str]) -> Iterator[None]:
    """Refuse every connection that would leave this machine, and keep its address."""
    connect = socket.socket.connect

    def guarded(sock: socket.socket, address: object) -> None:
        if sock.family == socket.AF_UNIX:
            return connect(sock, address)  # pyright: ignore[reportArgumentType] - passed through
        host = str(address[0] if isinstance(address, tuple) else address)
        refused.append(host)
        raise ConnectionRefusedError(f"Refused connection to {host}: a free eval run is offline.")

    with patch("socket.socket.connect", guarded):
        yield


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    passed_on = args[args.index("--") + 1 :] if "--" in args else []
    targets = args[: args.index("--")] if "--" in args else args
    os.environ["DEEPEVAL_DISABLE_DOTENV"] = "1"
    os.environ["DEEPEVAL_TELEMETRY_OPT_OUT"] = "1"
    os.environ["AGENT_TRACING"] = "false"
    os.environ[LAUNCHED] = "1"
    refused: list[str] = []
    with offline(refused):
        # main is where the commands are attached to the app; cli.app alone has none.
        from deepeval.cli.main import app  # pyright: ignore[reportPrivateImportUsage]

        try:
            app(["test", "run", *(targets or [str(HERE)]), *passed_on], standalone_mode=False)
            code = 0
        except SystemExit as stop:
            code = stop.code if isinstance(stop.code, int) else 1
    if refused:
        print(f"Not offline: this run tried to reach {', '.join(sorted(set(refused)))}.")
        return 1
    return code


if __name__ == "__main__":
    sys.exit(main())
