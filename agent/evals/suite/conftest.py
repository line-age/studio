"""The suite runs only from its launcher, which keeps it offline (evals/suite/__main__.py)."""

import os

import pytest

from evals.suite.__main__ import LAUNCHED
from evals.suite.select import LIVE


def pytest_sessionstart(session: pytest.Session) -> None:
    # The launcher leaves its own process id: pytest runs in that process, and a worker
    # is its child. A value left in a shell matches neither, so it starts nothing.
    if os.environ.get(LAUNCHED) not in (str(os.getpid()), str(os.getppid())):
        pytest.exit("Run the eval suite with `uv run python -m evals.suite`.", returncode=4)
    workers = session.config.getoption("numprocesses", None) or "PYTEST_XDIST_WORKER" in os.environ
    if os.environ.get(LIVE) == "1" and workers:
        pytest.exit("A live run is one process: its cap of model calls is one.", returncode=4)
