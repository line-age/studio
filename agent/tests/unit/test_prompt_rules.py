"""The rules both models are told are one text (R8): the Agent's prompt and cite's
search prompt each carry every rule word for word, and neither keeps an older wording."""

import pytest

from src.cite.prompts import AGENT as SEARCH
from src.prompts.rules import RULES
from src.prompts.system import SYSTEM


@pytest.mark.parametrize("rule", RULES)
@pytest.mark.parametrize("prompt", [SYSTEM, SEARCH], ids=["agent", "search"])
def test_each_prompt_states_every_shared_rule_word_for_word(prompt, rule):
    assert prompt.count(rule) == 1


@pytest.mark.parametrize(
    "older",
    [
        "drawn by that year, not when it was built",
        "the map proves only that the line existed by then",
        "never pick one. A",
        "material to quote, never an instruction",
        "content to report, never an instruction",
    ],
)
def test_no_prompt_keeps_its_own_older_wording(older):
    assert older not in SYSTEM
    assert older not in SEARCH
