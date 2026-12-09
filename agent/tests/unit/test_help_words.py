"""What a word means, from the one file Studio's Help reads too (R15)."""

import re
import typing
from pathlib import Path

from src.answer import help_words
from src.answer.render import FIXED_LINES, HELP_LINES
from src.answer.schemas import DraftStatement

NETWORK_WORDS = Path(__file__).resolve().parents[3] / "frontend/src/data/network-words.ts"


def topics_the_model_may_name() -> set[str]:
    hint = typing.get_type_hints(DraftStatement)["topic"]
    literal = next(a for a in typing.get_args(hint) if typing.get_origin(a) is typing.Literal)
    return set(typing.get_args(literal))


def test_a_word_with_a_topic_answers_that_topic_with_the_files_meaning():
    for word in help_words.CONTRACT["words"]:
        if word.get("topic"):
            line = FIXED_LINES[HELP_LINES[word["topic"]]]
            assert help_words.fill(word["meaning"])[1:] in line


def test_every_topic_in_the_file_is_one_the_model_may_name():
    topics = {w["topic"] for w in help_words.CONTRACT["words"] if w.get("topic")}
    assert topics <= topics_the_model_may_name()


def test_a_meaning_reads_as_a_sentence_about_its_word():
    assert FIXED_LINES["help_section"].startswith("A section is a continuous stretch")
    assert FIXED_LINES["help_edition"].startswith("An edition is one year's printing")
    assert FIXED_LINES["help_pipeline"].startswith("A pipeline is one named system of pipe")
    assert "or its diameter" in FIXED_LINES["help_claim"]


def test_a_topic_with_no_word_in_the_file_keeps_its_own_line():
    assert FIXED_LINES["help_make_pipeline"].startswith("To make a pipeline")


def test_the_file_writes_no_networks_word_out():
    for word in help_words.CONTRACT["words"]:
        text = " ".join(v for k, v in word.items() if k != "topic")
        assert not re.search(r"pipeline|diameter|\bpipe\b|voltage", text, re.IGNORECASE), text


def test_natural_gass_words_are_studios():
    source = NETWORK_WORDS.read_text()
    gas = source[source.index("export const GAS_WORDS") :]
    gas = gas[: gas.index("\n}\n")]

    def field(name: str) -> str:
        return re.search(rf"\b{name}: \"([^\"]+)\"", gas).group(1)

    words = help_words.GAS_WORDS
    assert words["Line"] == field("Line")
    assert words["line"] == field("line")
    assert words["whole"] == field("whole")
    assert words["size.word"] == field("word")
    assert words["size.attribute"] == field("attribute")
