import os

import pytest

from tests.support import offline

os.environ["DEEPEVAL_DISABLE_DOTENV"] = "1"
os.environ["DEEPEVAL_TELEMETRY_OPT_OUT"] = "1"


@pytest.fixture(autouse=True)
def _offline(monkeypatch):
    monkeypatch.setenv("AGENT_TRACING", "false")
    with offline():
        yield
