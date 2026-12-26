"""What a line as a whole is called in each network, told to the model with the question."""

import re
from pathlib import Path

import pytest

from src.agent.generate import prompt
from src.agent.question import question_of
from src.answer.schemas import NETWORKS
from src.clients.network_words import LINE_WORDS, line_sentence
from tests.support import studio_message

STUDIOS = Path(__file__).resolve().parents[3] / "frontend/src/data/network-words.ts"


def test_a_network_is_told_by_its_own_word_and_by_what_people_call_it():
    said = line_sentence("gas")
    assert 'a line is called a "pipeline"' in said
    assert '"trunk line"' in said


@pytest.mark.parametrize("network", ["water", None])
def test_a_network_with_no_words_yet_calls_it_a_line(network):
    said = line_sentence(network)
    assert 'a line is called a "line"' in said
    assert "pipeline" not in said


@pytest.mark.parametrize("network", NETWORKS)
def test_every_network_says_a_line_is_not_what_is_drawn(network):
    assert "What is drawn, filtered, selected or counted is sections" in line_sentence(network)


@pytest.mark.parametrize("network", ["gas", "electric"])
def test_the_question_carries_its_networks_word(network):
    message = studio_message("Hello", {"words": "Hello", "network": network}, id="q")
    assert line_sentence(network) in prompt.asked(question_of(message), None, False)


@pytest.mark.parametrize("network", ["gas", "electric"])
def test_the_word_is_the_one_studio_shows(network):
    source = STUDIOS.read_text()
    entry = source[source.index(f"export const {network.upper()}_WORDS") :]
    assert re.search(r'\bline: "([^"]+)"', entry).group(1) == LINE_WORDS[network].line


def test_only_known_networks_have_words():
    assert set(LINE_WORDS) <= set(NETWORKS)
