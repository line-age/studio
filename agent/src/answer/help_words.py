"""What a word means here, read from the one file Studio's Help dialog reads too.

`contract/help-words.json` holds each word Studio uses and its meaning, written once with
the network's words as slots ({Line}, {line}, {whole}, {size.word}, {size.attribute}).
Studio keeps a copy (`frontend/src/data/help-words.json`), held equal by its test. The
Agent answers in the words of the network on the screen, as Studio does.

A word with an Agent help topic becomes that topic's fixed line, "A section is ...";
a topic with no word in the file keeps its own line in `render.py`.
"""

import json
import re
from pathlib import Path

CONTRACT = json.loads(
    (Path(__file__).resolve().parents[2] / "contract" / "help-words.json").read_text()
)

# Each network's words, as Studio has them in `frontend/src/data/network-words.ts`
# (GAS_WORDS, ELECTRIC_WORDS); a test holds the two equal.
GAS_WORDS = {
    "Line": "Pipeline",
    "line": "pipeline",
    "lines": "pipelines",
    "whole": "One named system of pipe as a whole",
    "size.word": "diameter",
    "size.attribute": "Diameter",
}
ELECTRIC_WORDS = {
    "Line": "Line",
    "line": "line",
    "lines": "lines",
    "whole": "One named power line as a whole",
    "size.word": "voltage",
    "size.attribute": "Voltage",
}
_NO_WORDS_YET = {
    "Line": "Line",
    "line": "line",
    "lines": "lines",
    "whole": "One named line as a whole",
}
_WORDS = {"gas": GAS_WORDS, "electric": ELECTRIC_WORDS}

_SLOT = re.compile(r"\{([A-Za-z]+(?:\.[a-z]+)?)\}")


def words_of(network: str | None) -> dict[str, str]:
    return _WORDS.get(network or "", _NO_WORDS_YET)


def fill(text: str, network: str | None) -> str:
    words = words_of(network)
    return _SLOT.sub(lambda m: words[m.group(1)], text)


def meaning_of(word: dict[str, str], network: str | None) -> str:
    has_size = "size.word" in words_of(network)
    text = word["meaning"] if has_size else word.get("meaning_without_size", word["meaning"])
    return fill(text, network)


def _sentence(term: str, meaning: str) -> str:
    """A word and its meaning as one line: "A section is a continuous
    stretch ..."."""
    article = "An" if term[0].lower() in "aeiou" else "A"
    return f"{article} {term.lower()} is {meaning[0].lower()}{meaning[1:]}"


def help_lines(network: str | None) -> dict[str, str]:
    """The Agent's help lines for the words that have a topic, keyed as `render.py`
    keys its fixed lines (`help_section`)."""
    return {
        f"help_{word['topic']}": _sentence(fill(word["term"], network), meaning_of(word, network))
        for word in CONTRACT["words"]
        if word.get("topic")
    }
