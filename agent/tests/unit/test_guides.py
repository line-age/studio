"""The Agent's guides state rules plainly (the checks plan, R10).

A rule says when it applies and why. Capitals that shout (IMPORTANT, MUST, NEVER...) and
"double-check your work" stand in for that and are left out; none were in the guides
on 2026-12-10, and this keeps them out.
"""

import re
from pathlib import Path

from src.config import ROOT

CAPITALS = re.compile(r"\b(?:IMPORTANT|MUST|CRITICAL|NEVER|ALWAYS)\b")
DOUBLE_CHECK = re.compile(r"double[- ]check", re.IGNORECASE)


def shouted(text: str) -> list[int]:
    """The lines (from 1) that shout a rule: one of those words in capitals, or a
    double-check instruction."""
    return [
        n
        for n, line in enumerate(text.splitlines(), 1)
        if CAPITALS.search(line) or DOUBLE_CHECK.search(line)
    ]


def test_the_guides_state_rules_plainly() -> None:
    found = {
        str(path.relative_to(ROOT)): lines
        for path in sorted(ROOT.rglob("*.md"))
        if ".venv" not in path.parts and (lines := shouted(path.read_text(encoding="utf-8")))
    }
    assert not found, f"say when and why instead of shouting: {found}"


def test_a_shouted_rule_is_caught(tmp_path: Path) -> None:
    assert shouted("Read it.\nYou MUST read it.\nDouble-check it.\nnever twice") == [2, 3]
