"""What the model reads of each tool, held to the standard every tool is written to
(AGENTS.md, "How a tool is described")."""

import json
import re

import pytest

from evals.replay import _schema
from evals.world import FakeStore, load_world
from src.clients.screen_commands import FILTERS
from src.prompts.system import SYSTEM
from src.tools import TOOLS
from src.tools.filters import CATALOGUE_KEY, FilterArg
from tests.support import bound_tools

NEAR_TOOLS = {t.name for t in TOOLS}
ONE_NETWORKS = re.compile(
    r"\b(pipelines?|pipes?|diameters?|voltages?|roads?|mains?)\b", re.IGNORECASE
)
WRITING = re.compile(r"in your own words|your refs|\bsay\b", re.IGNORECASE)


def read_by_the_model(tool) -> str:
    return tool.description + json.dumps(_schema(tool.tool_call_schema))


@pytest.mark.parametrize("tool", TOOLS, ids=lambda t: t.name)
class TestEveryTool:
    def test_says_when_to_use_it_and_names_the_near_tool_to_use_instead(self, tool):
        assert "Use when:" in tool.description
        assert "Not for:" in tool.description
        instead = tool.description.split("Not for:")[1]
        assert any(name in instead for name in NEAR_TOOLS - {tool.name})

    def test_describes_every_argument(self, tool):
        schema = _schema(tool.tool_call_schema)
        nested = [d for d in schema.get("$defs", {}).values() if "properties" in d]
        for held in (schema, *nested):
            for name, argument in held["properties"].items():
                assert argument.get("description"), name

    def test_names_no_one_networks_word(self, tool):
        assert not ONE_NETWORKS.findall(read_by_the_model(tool))

    def test_leaves_how_to_answer_to_the_instructions(self, tool):
        assert not WRITING.findall(tool.description)

    def test_its_text_is_the_same_on_every_python(self, tool):
        assert not re.search(r"\n {4,}\S", tool.description)


@pytest.mark.parametrize(
    ("name", "example"),
    [(t.name, e) for t in TOOLS for e in (t.extras or {}).get("input_examples", [])],
)
def test_every_example_is_a_call_the_tool_takes(name, example):
    tools = {t.name: t for t in bound_tools(FakeStore(load_world("small")).client(), network="gas")}
    if example.get("set_handle") == "D1":
        tools["find_sections"].func()
    call = {"name": name, "args": example, "id": "c1", "type": "tool_call"}
    message = tools[name].invoke(call)
    assert message.status == "success" and message.artifact


def test_tools_with_dependent_arguments_come_with_examples():
    shown = {t.name for t in TOOLS if (t.extras or {}).get("input_examples")}
    assert shown == {"find_sections", "set_filters", "show", "set_style", "set_table", "move_map"}


def test_every_filter_of_studios_catalogue_can_be_named():
    names = _schema(FilterArg)["properties"]["filter"]["enum"]
    assert {CATALOGUE_KEY.get(n, n) for n in names} == set(FILTERS)


def test_the_instructions_name_no_one_networks_word_beside_the_answers_own_topics():
    topics = re.compile(r"make_pipeline|pipeline_facts|topic pipeline")
    assert not ONE_NETWORKS.findall(topics.sub("", SYSTEM))
