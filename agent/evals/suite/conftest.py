"""The suite runs only from its launcher, which keeps it offline (evals/suite/__main__.py)."""

import os

import pytest

from evals.suite.__main__ import LAUNCHED


def pytest_sessionstart(session: pytest.Session) -> None:
    if os.environ.get(LAUNCHED) != "1":
        pytest.exit("Run the eval suite with `uv run python -m evals.suite`.", returncode=4)
