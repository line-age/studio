"""Temporary (plan 2026-12-14-002, C1): freezes what the model sees, the system prompt,
the retry prompt and every tool as described, before the prompt's tool list is made from
`TOOLS` (C2, a pure refactoring). A recording's key rests on the same text
(`evals.replay.key_of`), so this changing means every recording is stale. Delete once C2
is merged; the commits that add tools change it on purpose."""

import hashlib
import json

from evals.replay import _schema
from src.prompts.retry import RETRY
from src.prompts.system import SYSTEM
from src.tools import TOOLS


def _view() -> str:
    described = [
        (
            t.name,
            t.description,
            json.dumps(_schema(t.tool_call_schema)["properties"], sort_keys=True),
            t.extras,
        )
        for t in TOOLS
    ]
    return json.dumps([SYSTEM, RETRY, described], sort_keys=True)


def test_the_model_sees_the_same_prompt_and_tools():
    assert hashlib.sha256(_view().encode()).hexdigest() == FROZEN


FROZEN = "5f20d11a029030edd2509ef056ffbf7e7b12ad31b1b6d548832f84495cc670b4"
