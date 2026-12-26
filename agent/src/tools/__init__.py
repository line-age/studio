"""The model's tools, defined once. Each returns words for the model and, as its
artifact, exactly what store returned: the artifact is what the grounding ledger is built
from. What a question owns reaches them as the loop's context (`QuestionContext`)."""

from typing import Protocol

from src.answer.widgets import ToolKey
from src.tools.context import find_nearby, read_context
from src.tools.features import read_feature
from src.tools.filters import set_filters
from src.tools.network import find_pipelines, find_sections
from src.tools.screen import move_map, set_style, set_table
from src.tools.show import show
from src.tools.together import pipeline_sections, sections_together
from src.tools.waiting import waiting_claims


class _Described(Protocol):
    description: str


def _as_the_model_saw_them[T: _Described](tools: list[T]) -> list[T]:
    """Each description with its lines indented eight spaces, as the model read them when
    the tools were closures on Python 3.12, the same on every Python: 3.13 and later strip
    a docstring's indentation, 3.12 keeps it, so the docstring's own margin goes first.
    Kept until a change to the descriptions gets its own eval run (agent/AGENTS.md: eval
    first); the recordings' keys rest on this text."""
    for t in tools:
        first, *rest = t.description.split("\n")
        margin = min((len(line) - len(line.lstrip()) for line in rest if line.strip()), default=0)
        t.description = "\n".join(
            [first, *(" " * 8 + line[margin:] if line.strip() else "" for line in rest)]
        )
    return tools


# In the order the model is shown them.
TOOLS = _as_the_model_saw_them(
    [
        read_feature,
        read_context,
        find_nearby,
        sections_together,
        pipeline_sections,
        find_sections,
        find_pipelines,
        waiting_claims,
        set_filters,
        show,
        set_style,
        set_table,
        move_map,
    ]
)
BY_NAME = {t.name: t for t in TOOLS}

# What Studio calls each tool on the working line (Figma "Agent: working states", board 2,
# `127:368`): the Agent names the kind, Studio says the words and draws the icon, so a
# tool's code name never reaches a person. Reads of store are Store; finding sections by
# a rule is Filter; counting is Count.
TOOL_KEYS: dict[str, ToolKey] = {
    "read_feature": "store",
    "read_context": "store",
    "find_nearby": "store",
    "sections_together": "store",
    "pipeline_sections": "store",
    "waiting_claims": "store",
    "find_sections": "filter",
    "set_filters": "filter",
    "show": "count",
    "find_pipelines": "store",
    "set_style": "style",
    "set_table": "column",
    "move_map": "map",
}
