"""How an answer in the model's own words reads: short, facts as a list, nothing before or
after it. Code counts it; what it says is judged elsewhere (evals/judge.py)."""

import re
from typing import Any

WORDS = 80
LINES = 8
LINE_WORDS = 18
BESIDE_A_DRAWING = 2

_OPENS = re.compile(
    r"^(sure|certainly|of course|here is|here are|here\'s|based on|great)\b", re.IGNORECASE
)
_CLOSES = re.compile(
    r"(let me know|would you like|do you want me|feel free|hope this)", re.IGNORECASE
)
_SENTENCE = re.compile(r"[.!?](?:\s|$)")


def problems(answer: dict[str, Any]) -> list[str]:
    drawn = any(s["kind"] == "widget" for s in answer["statements"])
    return [
        problem
        for s in answer["statements"]
        if s["kind"] == "answer"
        for problem in _problems(s["text"], drawn)
    ]


def _problems(text: str, drawn: bool) -> list[str]:
    listed = [line[2:] for line in text.split("\n") if line.startswith("- ")]
    found: list[str] = []
    if _OPENS.search(text):
        found.append("opens with words that say nothing")
    if _CLOSES.search(text):
        found.append("closes with an offer")
    if "**" in text or re.search(r"^#", text, re.MULTILINE):
        found.append("writes its own marks")
    if (n := len(text.split())) > WORDS:
        found.append(f"{n} words, more than {WORDS}")
    if len(listed) > LINES:
        found.append(f"a list of {len(listed)} lines, more than {LINES}")
    found += [
        f"a line of {n} words, more than {LINE_WORDS}"
        for line in listed
        if (n := len(line.split())) > LINE_WORDS
    ]
    if drawn and (listed or len(_SENTENCE.findall(text)) > BESIDE_A_DRAWING):
        found.append("says again what the drawing under it shows")
    return found
