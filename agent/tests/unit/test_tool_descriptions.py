"""The tool descriptions the model reads, and the recordings' keys built on them, are the
same on every Python: 3.12 keeps a docstring's indentation, 3.13 and later strip it."""

from dataclasses import dataclass

from src.tools import TOOLS, _as_the_model_saw_them


@dataclass
class _Tool:
    description: str


def _described(doc: str) -> str:
    return _as_the_model_saw_them([_Tool(description=doc)])[0].description


def test_a_description_reads_the_same_whether_its_docstring_kept_its_indentation_or_not():
    kept = "Read a feature by its id:\n    every claim.\n\n    And\n      a nested line."
    stripped = "Read a feature by its id:\nevery claim.\n\nAnd\n  a nested line."
    assert _described(kept) == _described(stripped)
    assert _described(stripped) == (
        "Read a feature by its id:\n        every claim.\n\n        And\n          a nested line."
    )


def test_every_tool_description_is_indented_eight_spaces_after_its_first_line():
    for t in TOOLS:
        rest = [line for line in t.description.split("\n")[1:] if line]
        assert rest, t.name
        assert min(len(line) - len(line.lstrip()) for line in rest) == 8, t.name


def test_find_sections_still_names_every_rule_it_takes_after_it_was_shortened():
    # Plan 2026-12-14-002, 4b: the description was cut by half; what it must keep.
    from src.tools.network import find_sections

    described = find_sections.description
    from evals.replay import _schema

    for arg in _schema(find_sections.tool_call_schema)["properties"]:
        assert f"`{arg}`" in described, arg
    for word in (*("is_not", "contains", "at_least", "at_most", "between"), "unknown"):
        assert word in described, word
    assert "the whole answer: call it" in " ".join(described.split())
