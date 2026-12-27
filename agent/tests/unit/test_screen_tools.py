"""The screen as the model tells it to change: set_style, set_table and move_map. Each is
one call that reads nothing and is the whole answer, made by Studio as a click would."""

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.flows import view_flow
from tests.support import bound_tools, recording, scripted, studio_message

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
            {"action": "hide", "line_name": "Alder"},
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
    [
        ("state", "state"),
        ("owner", "owner"),
        ("diameter", "diameter"),
        ("line", "pipeline"),
        ("proposed_line", "proposed_pipeline"),
        ("none", "none"),
    ],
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
    statement = told(world, "set_style", {"action": "hide"})
    assert statement["kind"] == "refusal"
    assert "Nothing is attached" in statement["text"]


@pytest.mark.parametrize(
    ("tool", "args", "says"),
    [
        ("set_style", {"action": "colour_by"}, "fact"),
        ("set_style", {"action": "colour_by", "fact": "voltage"}, "voltage"),
        ("set_style", {"action": "colour", "target": "line"}, "line_name"),
        ("set_table", {"group_by": "voltage"}, "voltage"),
        (
            "set_style",
            {"action": "colour", "target": "attached", "line_name": "Alder"},
            "not both",
        ),
        ("move_map", {"action": "open", "what": "sources", "fact": "wibble"}, "wibble"),
        ("set_filters", {"settings": [{"filter": "state", "value": "Ohio"}] * 2}, "once"),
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


@pytest.mark.parametrize(
    ("tool", "args", "change"),
    [
        ("set_style", {"action": "colour_by", "fact": "pressure"}, "colour"),
        ("set_table", {"group_by": "pressure"}, "group"),
    ],
)
def test_a_fact_the_network_has_not_is_never_swapped_for_another(tool, args, change):
    said = refused(tool, args)
    assert "nothing was changed" in said and f"never {change} by another" in said


def test_a_table_with_facts_is_pointed_to_the_answers_own():
    said = refused("set_table", {"list_rows": "line", "line_name": "Alder", "group_by": "state"})
    assert "`show`" in said


def test_every_network_colours_by_its_own_facts(world):
    assert call("set_style", {"action": "colour_by", "fact": "voltage"}, "electric").artifact
    assert "diameter" in refused(
        "set_style", {"action": "colour_by", "fact": "diameter"}, "electric"
    )


def answered(world, *steps, words="colour by owner, group by state and go to Colorado", view=None):
    model = recording(*steps)
    graph = build_graph(store=FakeStore(world).client(), model=model)
    question = {"words": words, "network": "gas", **({"view": view} if view else {})}
    out = graph.invoke({"messages": [studio_message(words, question, id="q")]})
    return out["answer"]["statements"], model


COLOUR = ("set_style", {"action": "colour_by", "fact": "owner"})
GROUP = ("set_table", {"group_by": "state"})
ZOOM = ("move_map", {"action": "zoom", "to": "place", "place": "Colorado"})
OHIO = ("set_filters", {"settings": [{"filter": "state", "value": "Ohio"}]})


def test_every_change_told_in_one_message_is_made_in_the_order_named(world):
    statements, model = answered(world, [OHIO, COLOUR, GROUP, ZOOM])

    assert [s["text"] for s in statements] == [
        "Told Studio to set its filters: in Ohio.",
        "Told Studio to colour the map by owner.",
        "Told Studio to group the table by state.",
        "Moved the map to Colorado.",
    ]
    assert len({s["view"]["id"] for s in statements}) == 4
    assert len(model.sent) == 1


def test_a_set_found_and_a_change_named_beside_it_are_both_made(world):
    found = ("find_sections", {"state": "Oklahoma", "then": "select"})

    statements, _ = answered(world, [found, COLOUR])

    changes = [s["view"] for s in statements if s["kind"] == "view_change"]
    assert [bool(v["select"]) for v in changes] == [True, False]
    assert changes[1]["colour_by"] == {"fact": "owner"}


def test_a_change_refused_beside_one_made_is_put_right_before_the_answer(world):
    refused_first = ("set_table", {"group_by": "smell"})

    statements, model = answered(world, [COLOUR, refused_first], [GROUP])

    assert "No group by smell" in model.sent[1]
    assert [s["text"] for s in statements] == [
        "Told Studio to colour the map by owner.",
        "Told Studio to group the table by state.",
    ]


def test_the_same_change_named_twice_is_made_once(world):
    refused_first = ("set_table", {"group_by": "smell"})

    statements, _ = answered(world, [COLOUR, refused_first], [COLOUR, GROUP])

    assert len(statements) == 2


def test_the_model_is_told_which_filters_are_on_and_that_a_new_one_adds(world):
    _, model = answered(world, [OHIO], view={"filters": ["State is Texas"]})

    assert "Filters already on: State is Texas. A new one adds to them." in model.sent[0]


def test_a_line_named_is_coloured_whatever_is_attached(world):
    red = {"action": "colour", "line_name": "Alder", "colour": "red"}

    drawn = told(world, "set_style", red, about=[a_section(world)])["view"]["colour_set"]

    assert (drawn["named"], drawn["section_ids"]) == ("Alder", [])


@pytest.mark.parametrize(
    "words",
    [
        "colour by owner, group by state and go to Colorado",
        "zoom to Colorado and colour by owner",
        "Clear the filters, then zoom to Ohio",
        "group by state and hide Alder",
    ],
)
def test_several_changes_in_one_message_are_the_models_to_read(world, words):
    statements, model = answered(world, [COLOUR, GROUP], words=words)

    assert len(model.sent) == 1 and len(statements) == 2


@pytest.mark.parametrize(
    "words",
    [
        "Clear the filters and move the map to the Alder pipeline",
        "Drop the filters, then hide the Alder pipeline",
        "Take me to Ohio and open the Alder pipeline",
        "colour by owner, group by state and hide one line",
        "zoom to Ohio and remove the filters",
        "zoom to Ohio & colour by owner",
        "Zoom to Ohio. Hide Alder",
        "Colour Alder red. Group by state",
        "Open S-0142. Hide Alder",
        "Hide Alder, Colour Birch red",
        "hide Alder and take the Birch pipeline off the map",
        "filter to Ohio and take me to the Alder pipeline",
        "remove the filter on state and show the Alder pipeline",
        "take off the state filter and hide the Alder pipeline",
        "remove the state filter, then open the Alder pipeline",
        "drop the grouping and colour the Alder pipeline red",
        "move the map north and show the Alder pipeline",
        "How do I open a claim and accept it?",
        "What happens when I open a proposal and approve it?",
        "Who can accept, reject or approve a claim?",
        "How do I review a claim and reject it?",
        "Can I select several claims and accept them all?",
        "Ok, zoom to Ohio and hide Alder",
    ],
)
def test_several_changes_that_name_a_line_are_not_taken_for_a_change_to_the_data(world, words):
    statements, model = answered(world, [COLOUR, GROUP], words=words)

    assert len(model.sent) == 1 and len(statements) == 2


@pytest.mark.parametrize(
    "words",
    [
        "zoom to Ohio and remove this section from the pipeline",
        "join these, then open the new pipeline",
        "merge these two and colour the new pipeline red",
        "take these and move to the Alder pipeline",
        "Take S-0142 and S-0143 and move into the Alder pipeline",
        "make these one pipeline called Birch and colour it red",
        "set the owner to Alder Gas and hide Birch",
        "rename this pipeline to Alder and colour it red",
        "move these to the Alder pipeline and open it",
        "zoom to Ohio, add these to the Alder pipeline and open it",
        "select these and add them to the Alder pipeline, then zoom to Ohio",
        "hide Alder and set the diameter to 12 in, then zoom to Ohio",
        "show these and rename the pipeline to Birch, then hide Alder",
        "zoom to Ohio, accept it and open S-0142",
        "zoom to Ohio, change the owner to Alder Gas and open it",
        "hide Alder and update the diameter to 12 in, then zoom to Ohio",
        "select these and include them in the Alder pipeline, then zoom to Ohio",
        "select these and place them in the Alder pipeline, then zoom to Ohio",
        "show this and correct the owner to Alder Gas, then hide Birch",
        "move these to Alder on the map and zoom to Ohio",
        "move these to Map Gas and hide Alder",
        "select these and add S-0142 to the Alder pipeline, then zoom to Ohio",
        "select these and merge them, then open the new pipeline",
        "select these and join them, then colour the new pipeline red",
        "select these and move into the Alder pipeline",
        "show these and move to the Alder pipeline",
    ],
)
def test_a_change_to_the_data_beside_one_to_the_screen_is_asked_for_alone(world, words):
    [statement], model = answered(world, [COLOUR], words=words)

    assert statement["text"].startswith("Ask for a change to the data in a message of its own")
    assert not model.sent


@pytest.mark.parametrize(
    ("words", "kind"),
    [
        ("Ok, colour the map by owner", "colour_by"),
        ("Okay, zoom to Ohio", "zoom"),
        ("And zoom to Ohio", "zoom"),
        ("Then clear the filters", "clear"),
        ("Please, group by state", "group"),
        ("So, hide Alder", "style"),
        ("Now, open S-0142", "look"),
        ("hide the Alder and Clear Fork pipeline", "style"),
        ("open the Mt. Open Hill pipeline", "look"),
        ("hide the Example Corp. Group line", "style"),
        ("zoom to St. Clair, Michigan", "zoom"),
    ],
)
def test_one_change_is_still_read_by_code_however_it_opens(words, kind):
    intent = view_flow.read_intent(words)

    assert intent is not None and intent.kind == kind


def test_a_filter_found_and_filters_cleared_keep_the_order_named(world):
    cleared = ("set_filters", {"settings": []})
    found = ("find_sections", {"state": "Oklahoma", "then": "filter"})

    statements, _ = answered(world, [cleared, found])

    assert [s["view"]["filter"] for s in statements] == ["clear", "set"]


def test_two_sets_found_in_one_message_are_both_used(world):
    ohio = ("find_sections", {"state": "Ohio", "then": "filter"})
    oklahoma = ("find_sections", {"state": "Oklahoma", "then": "select"})

    statements, _ = answered(world, [ohio, oklahoma])

    changes = [s["view"] for s in statements if s["kind"] == "view_change"]
    assert [(bool(v["filter"]), bool(v["select"])) for v in changes] == [
        (True, False),
        (False, True),
    ]


def test_a_change_that_could_not_be_made_is_said_beside_those_that_were(world):
    draft = {"statements": [{"kind": "greeting", "text": "", "refs": []}]}
    hide = ("set_style", {"action": "hide", "line_name": "Alder"})

    five, _ = answered(world, [OHIO, COLOUR, GROUP, ZOOM, hide], draft)
    refused_one, _ = answered(world, [COLOUR, ("set_table", {"group_by": "smell"})], draft)

    for statements in (five, refused_one):
        assert statements[-1]["text"].startswith("I could not do the rest")
        assert statements[0]["kind"] == "view_change"


@pytest.mark.parametrize(
    "words",
    [
        "set the owner to Smith, Turn & Sons",
        "rename this pipeline to Alder, Clear Fork",
        "make these one pipeline called Alder, Open Hill",
        "set the diameter to 12 in, please",
    ],
)
def test_a_value_with_a_comma_in_it_is_one_change(words):
    assert view_flow.several(words) == []
