"""What a word means, from the one file Studio's Help reads too (R15)."""

import re
import typing
from pathlib import Path

import pytest

from src.agent.graph import build_graph
from src.answer import help_words
from src.answer.render import FIXED_LINES, HELP_LINES, fixed_lines
from src.answer.schemas import NETWORKS, DraftStatement
from tests.support import scripted, studio_message

NETWORK_WORDS = Path(__file__).resolve().parents[3] / "frontend/src/data/network-words.ts"


def topics_the_model_may_name() -> set[str]:
    hint = typing.get_type_hints(DraftStatement)["topic"]
    literal = next(a for a in typing.get_args(hint) if typing.get_origin(a) is typing.Literal)
    return set(typing.get_args(literal))


def test_a_word_with_a_topic_answers_that_topic_with_the_files_meaning():
    for word in help_words.CONTRACT["words"]:
        if word.get("topic"):
            line = fixed_lines("gas")[HELP_LINES[word["topic"]]]
            assert help_words.fill(word["meaning"], "gas")[1:] in line


def test_every_topic_in_the_file_is_one_the_model_may_name():
    topics = {w["topic"] for w in help_words.CONTRACT["words"] if w.get("topic")}
    assert topics <= topics_the_model_may_name()


def test_a_meaning_reads_as_a_sentence_about_its_word():
    assert fixed_lines("gas")["help_section"].startswith("A section is a continuous stretch")
    assert fixed_lines("gas")["help_edition"].startswith("An edition is one year's printing")
    assert fixed_lines("gas")["help_pipeline"].startswith("A pipeline is one named system of pipe")
    assert "or its diameter" in fixed_lines("gas")["help_claim"]


def test_a_topic_with_no_word_in_the_file_keeps_its_own_line():
    assert fixed_lines("gas")["help_make_pipeline"].startswith("To make a pipeline")


def test_the_file_writes_no_networks_word_out():
    for word in help_words.CONTRACT["words"]:
        text = " ".join(v for k, v in word.items() if k != "topic")
        assert not re.search(r"pipeline|diameter|\bpipe\b|voltage", text, re.IGNORECASE), text


@pytest.mark.parametrize("network", ["gas", "electric"])
def test_a_networks_words_are_studios(network):
    source = NETWORK_WORDS.read_text()
    entry = source[source.index(f"export const {network.upper()}_WORDS") :]
    entry = entry[: entry.index("\n}\n")]
    size = entry[entry.index("size: {") :]

    def field(name: str, text: str = entry) -> str:
        return re.search(rf"\b{name}: \"([^\"]+)\"", text).group(1)

    assert help_words.words_of(network) == {
        "Line": field("Line"),
        "line": field("line"),
        "lines": field("lines"),
        "whole": field("whole"),
        "size.word": field("word", size),
        "size.attribute": field("attribute", size),
    }


@pytest.mark.parametrize("network", [n for n in (*NETWORKS, None) if n != "gas"])
def test_no_fixed_line_of_another_network_says_a_gas_word(network):
    for key, line in fixed_lines(network).items():
        assert not re.search(r"pipe|diameter|\bgas\b", line, re.IGNORECASE), key


def test_no_fixed_line_is_written_for_one_network():
    for key, line in FIXED_LINES.items():
        assert not re.search(r"pipe|diameter|voltage|\bgas\b", line, re.IGNORECASE), key


@pytest.mark.parametrize("network", [*NETWORKS, None])
def test_every_slot_is_filled(network):
    assert not [k for k, line in fixed_lines(network).items() if "{" in line]


@pytest.mark.parametrize(
    ("network", "lines"), [("gas", "pipelines"), ("electric", "lines"), ("water", "lines")]
)
def test_a_greeting_names_what_the_network_on_screen_holds(network, lines):
    message = studio_message("Hello", {"words": "Hello", "network": network}, id="q")
    model = scripted({"statements": [{"kind": "greeting", "text": "", "refs": []}]})
    out = build_graph(store=None, model=model).invoke({"messages": [message]})
    assert [s["text"] for s in out["answer"]["statements"]] == [
        (
            f"Hello. Ask me about this network: its sections, its {lines}, the sources behind "
            "them, or how Studio works."
        )
    ]


def test_a_network_with_no_size_fact_explains_a_claim_without_one():
    assert fixed_lines("water")["help_claim"].endswith("such as its owner.")
