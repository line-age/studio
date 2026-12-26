"""How long an answer may be beside a drawing: a sentence or two, and no list."""

import re

BESIDE_A_DRAWING = 2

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
