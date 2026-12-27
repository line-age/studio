"""How long an answer may be: eighty words and short lines; beside a drawing a sentence or
two, and no list."""

import re

BESIDE_A_DRAWING = 2
WORDS = 80
LINE_WORDS = 18

_QUOTED = re.compile(r'"[^"]*"|“[^”]*”')
_CITED = re.compile(r"\b(?:vol|no|pp?)\.(?=\s*\d)", re.IGNORECASE)
_END = re.compile(r"[.!?](?=\s+[A-Z0-9\"“-]|\s*$)", re.MULTILINE)


def sentences(text: str) -> int:
    plain = _CITED.sub(" ", _QUOTED.sub("quoted", text)).strip()
    ends = len(_END.findall(plain))
    return ends if not plain or plain[-1] in ".!?" else ends + 1


def repeats_a_drawing(text: str) -> bool:
    listed = any(line.startswith("- ") for line in text.split("\n"))
    return listed or sentences(text) > BESIDE_A_DRAWING


def long_lines(text: str) -> list[int]:
    listed = [line[2:] for line in text.split("\n") if line.startswith("- ")]
    return [n for line in listed if (n := len(line.split())) > LINE_WORDS]


def too_long(text: str) -> list[str]:
    """How a text is over its length, in words for the one who wrote it."""
    found = [f"{n} words, over {WORDS}"] if (n := len(text.split())) > WORDS else []
    return found + [f"a line of {n} words, over {LINE_WORDS}" for n in long_lines(text)]
