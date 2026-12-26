"""The screen as the model tells it to change: set_style, set_table and move_map. Each is
one call that reads nothing and is the whole answer, made by Studio as a click would."""

import pytest

from evals.replay import _schema
from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.tools import BY_NAME
from tests.support import bound_tools, scripted, studio_message

SCREEN = ("set_style", "set_table", "move_map")
NO_STORE = object()


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def told(world, tool, args, *, about=(), words="Do that for me"):
    """What Studio is sent when the model answers with this one call. The script holds no
    second step, so a loop that went on would fail."""
    graph = build_graph(
        store=FakeStore(world).client(), model=scripted([(tool, args)]), cite=None, writer=None
    )
    question = {"words": words, "about": list(about)}
    out = graph.invoke({"messages": [studio_message(words, question, id="q")]})
    [statement] = out["answer"]["statements"]
    return statement


def call(tool, args, network="gas"):
    bound = next(t for t in bound_tools(NO_STORE, network=network) if t.name == tool)
    return bound.invoke({"name": tool, "args": args, "id": "c1", "type": "tool_call"})


def refused(tool, args, network="gas"):
    message = call(tool, args, network)
    assert message.artifact == {}
    return message.content


def a_section(world):
    section = next(f for f in world["features"].values() if f["kind"] == "section")
    return {"kind": "section", "id": section["id"]}


@pytest.mark.parametrize(
    ("tool", "args", "part", "expected"),
    [
        ("set_style", {"action": "colour_by", "fact": "owner"}, "colour_by", {"fact": "owner"}),
        (
            "set_style",
            {"action": "colour_by", "fact": "first_seen"},
            "colour_by",
            {"fact": "first_seen"},
        ),
        (
            "set_style",
            {"action": "colour", "target": "line", "line_name": "Alder", "colour": "red"},
            "colour_set",
            {"named": "Alder", "colour": "red", "fade_others": False},
        ),
        (
            "set_style",
            {"action": "colour", "target": "selection", "colour": "pink", "fade_others": True},
            "colour_set",
            {"selection": True, "colour": "purple", "asked": "pink", "fade_others": True},
        ),
        (
            "set_style",
            {"action": "line_style", "line_name": "Alder", "hidden": True},
            "style",
            {"named": "Alder", "hidden": True, "label": None},
        ),
        ("set_table", {"list_rows": "all"}, "choose", {"kind": "all"}),
        ("set_table", {"list_rows": "unplaced"}, "choose", {"kind": "unplaced"}),
        (
            "set_table",
            {"list_rows": "line", "line_name": "Alder"},
            "choose",
            {"kind": "pipeline", "named": "Alder"},
        ),
        ("move_map", {"action": "zoom", "to": "place", "place": "Ohio"}, "fit", {"place": "Ohio"}),
        ("move_map", {"action": "zoom", "to": "selection"}, "fit", {"selection": True}),
        ("move_map", {"action": "open", "what": "filters"}, "look", {"what": "filters"}),
        (
            "move_map",
            {"action": "open", "what": "line", "name": "Alder"},
            "look",
            {"what": "pipeline", "named": "Alder"},
        ),
        (
            "move_map",
            {"action": "open", "what": "sources", "name": "S-0142", "fact": "owner"},
            "look",
            {"what": "sources", "named": "S-0142", "attribute": "owner"},
        ),
    ],
)
def test_one_call_is_the_whole_answer_and_studio_makes_the_change(
    world, tool, args, part, expected
):
    statement = told(world, tool, args)
    assert statement["kind"] == "view_change"
    assert statement["view"]["told"] and statement["view"]["network"] == "gas"
    assert expected.items() <= statement["view"][part].items()


@pytest.mark.parametrize(
    ("group_by", "expected"),
    [("state", "state"), ("proposed_line", "proposed_pipeline"), ("none", "none")],
)
def test_the_table_is_grouped_by_the_fact_named_or_not_at_all(world, group_by, expected):
    assert told(world, "set_table", {"group_by": group_by})["view"]["group"] == expected


def test_the_attached_section_is_meant_when_nothing_is_named(world):
    section = a_section(world)
    coloured = told(world, "set_style", {"action": "colour", "colour": "green"}, about=[section])
    assert coloured["view"]["colour_set"]["section_ids"] == [section["id"]]
    opened = told(world, "move_map", {"action": "open", "what": "section"}, about=[section])
    assert opened["view"]["look"]["section_id"] == section["id"]
    zoomed = told(world, "move_map", {"action": "zoom", "to": "attached"}, about=[section])
    assert zoomed["view"]["fit"]["section_ids"] == [section["id"]]


def test_a_thing_nobody_named_or_attached_gets_the_line_that_says_so(world):
    statement = told(world, "set_style", {"action": "line_style", "label": True})
    assert statement["kind"] == "refusal"
    assert "Nothing is attached" in statement["text"]


@pytest.mark.parametrize(
    ("tool", "args", "says"),
    [
        ("set_style", {"action": "colour_by"}, "fact"),
        ("set_style", {"action": "colour_by", "fact": "voltage"}, "voltage"),
        ("set_style", {"action": "colour", "target": "line"}, "line_name"),
        ("set_style", {"action": "line_style", "line_name": "Alder"}, "hidden"),
        ("set_table", {}, "group_by"),
        ("set_table", {"group_by": "state", "list_rows": "all"}, "one"),
        ("move_map", {"action": "zoom"}, "to"),
        ("move_map", {"action": "zoom", "to": "place"}, "place"),
        ("move_map", {"action": "open"}, "what"),
        ("move_map", {"action": "open", "what": "sources"}, "fact"),
    ],
)
def test_a_call_that_says_too_little_is_told_what_to_give(tool, args, says):
    assert says in refused(tool, args)


def test_every_network_colours_by_its_own_facts(world):
    assert call("set_style", {"action": "colour_by", "fact": "voltage"}, "electric").artifact
    assert "diameter" in refused(
        "set_style", {"action": "colour_by", "fact": "diameter"}, "electric"
    )


@pytest.mark.parametrize("name", SCREEN)
def test_each_tool_is_written_to_the_standard(name):
    tool = BY_NAME[name]
    schema = _schema(tool.tool_call_schema)
    assert all(p.get("description") for p in schema["properties"].values())
    assert "Use when" in tool.description and "Not for" in tool.description
    for given in tool.extras["input_examples"]:
        assert call(name, given).artifact
    said = (tool.description + str(schema["properties"])).lower()
    assert not {"pipeline", "diameter", "voltage"} & set(said.replace(".", " ").split())
