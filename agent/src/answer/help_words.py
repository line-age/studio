"""What a word means here, read from the one file Studio's Help dialog reads too.

`contract/help-words.json` holds each word Studio uses and its meaning, written once with
the network's words as slots ({Line}, {line}, {whole}, {size.word}, {size.attribute}).
Studio keeps a copy (`frontend/src/data/help-words.json`), held equal by its test. The
Agent answers in natural gas's words: it is not taught another network yet.

A word with an Agent help topic becomes that topic's fixed line, "A section is ...";
a topic with no word in the file keeps its own line in `render.py`.
"""

import json
import re
from pathlib import Path

CONTRACT = json.loads(
    (Path(__file__).resolve().parents[2] / "contract" / "help-words.json").read_text()
)

# Natural gas's words, as Studio has them in `frontend/src/data/network-words.ts`
# (GAS_WORDS); a test holds the two equal.
GAS_WORDS = {
    "Line": "Pipeline",
    "line": "pipeline",
    "whole": "One named system of pipe as a whole",
    "size.word": "diameter",
    "size.attribute": "Diameter",
}

_SLOT = re.compile(r"\{([A-Za-z]+(?:\.[a-z]+)?)\}")


def fill(text: str, words: dict[str, str] = GAS_WORDS) -> str:
    return _SLOT.sub(lambda m: words[m.group(1)], text)


def _sentence(term: str, meaning: str) -> str:
    """A word and its meaning as one line: "A section is a continuous
    stretch ..."."""
    article = "An" if term[0].lower() in "aeiou" else "A"
    return f"{article} {term.lower()} is {meaning[0].lower()}{meaning[1:]}"


def help_lines() -> dict[str, str]:
    """The Agent's help lines for the words that have a topic, keyed as `render.py`
    keys its fixed lines (`help_section`)."""
    return {
        f"help_{word['topic']}": _sentence(fill(word["term"]), fill(word["meaning"]))
        for word in CONTRACT["words"]
        if word.get("topic")
    }
