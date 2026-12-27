"""Questions across the whole network (network.py, tools.find_sections), on the two
invented worlds; and the score's own recount of every count."""

import json
import re

import pytest

from evals.judge import _worked_out_problems
from evals.world import FakeStore, load_world
from src.answer.grounding import problems_of, reads_from
from src.answer.render import render
from src.answer.schemas import Draft
from src.tools.network import WhereArg
from tests.support import bound_tools

RULES = [
    {},
    {"lacking": "owner"},
    {"lacking": "name"},
    {"lacking": "operator"},
    {"lacking": "diameter"},
    {"first_shown": 1932},
    {"first_shown": 1800},
    {"state": "Oklahoma"},
    {"state": "arkansas"},
    {"in_line": True},
    {"in_line": False},
    {"proposal_waiting": True},
    {"lacking": "diameter", "state": "Arkansas"},
    {"lacking": "owner", "first_shown": 1938, "in_line": False},
    {"where": [WhereArg(attribute="diameter", comparison="is", value="20 in")]},
    {"where": [WhereArg(attribute="diameter", comparison="is", value="406.4 mm")]},
    {"end": "proposed"},
    {"end": "no_longer_shown"},
    {"longer_than_km": 76},
    {"shorter_than_km": 50},
    {
        "where": [WhereArg(attribute="diameter", comparison="is", value="20 in")],
        "state": "Oklahoma",
        "longer_than_km": 10,
    },
    {"first_shown_from": 1930, "first_shown_to": 1935},
    {"first_shown_from": 1932},
    {"first_shown_to": 1932},
    {"first_shown_from": 1939, "first_shown_to": 1950},
    {"near": "Moffat, Colorado"},
    {"near": "Westcliffe", "within_km": 20},
    {"near": "Imboden, AR", "lacking": "owner"},
]
PIPELINE_RULES = [
    {},
    {"lacking": "owner"},
    {"lacking": "name"},
    {"lacking": "operator"},
    {"proposed_only": True},
    {"proposed_only": False},
    {"lacking": "operator", "proposed_only": False},
]


@pytest.fixture(scope="module", params=["small", "wide"])
def world(request):
    return load_world(request.param)


def find(world, **rules):
    tool = bound_tools(FakeStore(world).client())[5]
    content, artifact = tool.func(**rules)
    return (json.loads(content)["worked_out"][0]["text"] if artifact else content), artifact


def _refs(artifact):
    return [{"type": "feature", "id": i} for i in artifact["worked_out"][0]["rests_on"]]


@pytest.mark.parametrize("rules", RULES, ids=lambda r: str(r) or "none")
def test_every_count_is_the_one_the_score_makes_again_from_the_world(world, rules):
    text, artifact = find(world, **rules)
    assert _worked_out_problems("statement", text, _refs(artifact), world)[0] == [], text


def test_a_wrong_count_a_wrong_total_or_a_wrong_name_is_caught():
    world = load_world("small")
    text, artifact = find(world, lacking="owner")
    # Three sections are in a pipeline with an owner: store counts it as theirs.
    assert text.startswith("Sections with no known owner: 11 of the 20 in the network.")
    refs = _refs(artifact)
    for old, new in (("11 of", "12 of"), ("of the 20", "of the 21")):
        assert _worked_out_problems("statement", text.replace(old, new), refs, world)[0] != []
    has_owner = [{"type": "feature", "id": world["codes"]["s02"]}]
    assert _worked_out_problems("statement", text, has_owner, world)[0] != []


def test_the_rule_is_said_in_the_sentence_and_rules_combine():
    world = load_world("small")
    text, _ = find(world, lacking="diameter", state="Arkansas")
    assert text.startswith("Sections with no known diameter and in Arkansas: 4 of the 20")
    assert " They are: " in text


def test_no_rule_counts_the_network_and_its_pipelines():
    text, _ = find(load_world("small"))
    assert text == "The network has 20 sections."


def test_only_the_first_ten_are_named_and_the_rest_counted():
    tool = bound_tools(FakeStore(load_world("wide")).client())[5]
    content, artifact = tool.func(lacking="owner")
    result = json.loads(content)
    text = result["worked_out"][0]["text"]
    assert " The first 10 are: " in text and len(artifact["worked_out"][0]["rests_on"]) == 10
    assert "gap table" in result["display"] and "automatically" in result["display"]
    assert result["worked_out"][0]["handle"] in artifact["widgets"]


def test_none_and_one_are_said_plainly():
    world = load_world("small")
    assert find(world, first_shown=1800)[0] == (
        "Sections first shown on the 1800 map: 0 of the 20 in the network."
    )
    text, _ = find(world, state="Colorado", in_line=True)
    assert ": 1 of the 20 in the network. It is section " in text


def test_a_state_that_is_none_and_a_fact_that_cannot_be_lacked_are_refused():
    world = load_world("small")
    assert find(world, state="Narnia") == (
        "There is no US state called Narnia. Give its full name.",
        {},
    )
    assert find(world, lacking="route")[1] == {}


def test_a_listing_that_was_cut_off_says_so():
    from src.worked_out import network

    world = load_world("small")
    sections = network.sections_of(FakeStore(world).client().sections().rows)
    fact = network.network_fact(sections, sections[:2], ["in Oklahoma"], True, lambda: "W1")
    assert fact.text.endswith("The list of sections was cut off, so there may be more.")


def test_the_sentence_passes_the_agents_own_check_and_names_link_to_sections():
    world = load_world("small")
    _, artifact = find(world, state="Oklahoma")
    read = reads_from([artifact])
    handle = artifact["worked_out"][0]["handle"]
    draft = Draft.model_validate(
        {
            "statements": [
                {
                    "kind": "worked_out",
                    "text": "",
                    "refs": [{"key": "w1", "type": "worked_out", "id": handle}],
                }
            ]
        }
    )
    answer = render(draft, read)
    assert problems_of(draft, answer, read) == []
    assert len([r for r in answer.statements[0].refs if r.type == "feature"]) == 6


def pipelines(world, **rules):
    tool = bound_tools(FakeStore(world).client())[6]
    content, artifact = tool.func(**rules)
    return (json.loads(content)["worked_out"][0]["text"] if artifact else content), artifact


@pytest.mark.parametrize("rules", PIPELINE_RULES, ids=lambda r: ",".join(r) or "none")
def test_every_count_of_pipelines_is_made_again_by_the_score(world, rules):
    text, artifact = pipelines(world, **rules)
    assert _worked_out_problems("statement", text, _refs(artifact), world)[0] == [], text


def test_pipelines_are_counted_named_and_a_wrong_count_is_caught():
    world = load_world("small")
    assert pipelines(world)[0] == "The network has 2 pipelines, 1 of them only proposed."
    text, artifact = pipelines(world, lacking="operator", proposed_only=False)
    assert text.endswith(": 1 of the 2 in the network. It is the pipeline Example trunk line.")
    wrong = text.replace("1 of the 2", "2 of the 2")
    assert _worked_out_problems("statement", wrong, _refs(artifact), world)[0] != []


def test_a_size_that_is_not_a_number_is_sent_back():
    world = load_world("small")
    big = [WhereArg(attribute="diameter", comparison="is", value="big")]
    assert find(world, where=big) == ("Give a number and a unit, like 12 in.", {})


def test_a_wrong_count_by_diameter_end_or_length_is_caught():
    world = load_world("small")
    size = [WhereArg(attribute="diameter", comparison="is", value="20 in")]
    for rules in ({"where": size}, {"end": "proposed"}, {"longer_than_km": 76}):
        text, artifact = find(world, **rules)
        wrong = re.sub(r": (\d+) of the", lambda m: f": {int(m.group(1)) + 1} of the", text)
        assert _worked_out_problems("statement", wrong, _refs(artifact), world)[0] != [], text


def test_a_span_of_years_counts_both_ends_and_may_be_open_at_either():
    world = load_world("small")
    assert find(world, first_shown_from=1932, first_shown_to=1938)[0].startswith(
        "Sections first shown on a map of 1932 to 1938: 17 of the 20"
    )
    assert find(world, first_shown_from=1932)[0].startswith(
        "Sections first shown on a map of 1932 or later: 17 of the 20"
    )
    assert find(world, first_shown_to=1931)[0].startswith(
        "Sections first shown on a map of 1931 or earlier: 2 of the 20"
    )


def test_near_a_town_is_5_km_of_the_drawn_line_unless_a_distance_is_given():
    world = load_world("small")
    near, _ = find(world, near="Moffat")
    assert near.startswith("Sections within 5 km of Moffat, Colorado as drawn: ")
    wider, _ = find(world, near="Moffat", within_km=50)
    assert wider.startswith("Sections within 50 km of Moffat, Colorado as drawn: ")
    count = lambda text: int(re.search(r": (\d+) of the", text).group(1))
    assert count(wider) >= count(near) > 0


def test_a_town_in_several_states_is_the_one_near_the_network_or_the_person_is_asked():
    world = load_world("small")
    # Walters is in Minnesota and Oklahoma; only Oklahoma's is near a section.
    text, _ = find(world, near="Walters", within_km=20)
    assert "of Walters, Oklahoma as drawn" in text
    # Temple is in Georgia, Oklahoma and Texas; far enough out, two are near.
    asked, artifact = find(world, near="Temple", within_km=2_000)
    assert artifact == {}
    assert asked.startswith("There are towns called Temple in ")
    assert "Ask which" in asked


def test_the_state_given_picks_the_town_and_a_town_that_is_none_is_said():
    world = load_world("small")
    assert "Temple, Texas as drawn" in find(world, near="Temple, TX")[0]
    assert "Temple, Georgia as drawn" in find(world, near="Temple, georgia")[0]
    assert find(world, near="Exampleton") == (
        "There is no town called Exampleton in the list of US towns.",
        {},
    )
    assert find(world, near="Moffat, Texas")[0] == (
        "There is no town called Moffat in Texas in the list of US towns."
    )


def test_two_towns_of_one_name_in_one_state_are_told_apart_by_the_network():
    from src.worked_out.network import town_named

    # Two towns called Windsor in Illinois: naming the state cannot tell them apart.
    world = load_world("small")
    assert "of Windsor, Illinois as drawn" in find(world, near="Windsor, Illinois")[0]
    assert town_named("Windsor, IL", []) == (
        "There are 2 towns called Windsor in Illinois, and I cannot tell which is meant. "
        "Name another town near it."
    )


# A section's size, read from its claims ----------------------------------------------------


def _sized(size):
    return [WhereArg(attribute="diameter", comparison="is", value=size)]


def test_a_size_search_asks_for_the_summary():
    store = FakeStore(load_world("small"))
    tool = bound_tools(store.client())[5]
    tool.func(where=_sized("16 in"))
    assert any("include=summary" in r for r in store.requests if r.startswith("/sections"))


def test_a_section_whose_sizes_disagree_is_found_by_the_size_that_holds_only():
    # s07: 16 in on the 1938 map, 20 in in a 1930 journal. The later holds, as its row shows.
    world = load_world("small")
    s07 = world["codes"]["s07"]
    for size, found in (("16 in", True), ("20 in", False)):
        _, artifact = find(world, where=_sized(size))
        assert (s07 in artifact["found"]["ids"]) is found, size


def test_a_size_is_found_in_any_unit_the_rules_file_converts():
    world = load_world("small")
    for inches, mm in (("16 in", "406.4 mm"), ("20 in", "508 mm")):
        a, b = find(world, where=_sized(inches))[1], find(world, where=_sized(mm))[1]
        assert a["found"]["ids"] and a["found"]["ids"] == b["found"]["ids"], inches
    in_mm = [WhereArg(attribute="diameter", comparison="at_least", value="406.4 mm")]
    in_in = [WhereArg(attribute="diameter", comparison="at_least", value="16 in")]
    assert (
        find(world, where=in_mm)[1]["found"]["ids"] == find(world, where=in_in)[1]["found"]["ids"]
    )


def test_a_size_goes_to_studio_as_a_row_of_its_own_fact_in_the_unit_asked():
    _, artifact = find(load_world("small"), where=_sized("406.4 mm"))
    [said] = artifact["found"]["settings"]
    assert said["setting"].filter is None
    assert (said["setting"].fact, said["setting"].values) == ("diameter", ("406.4 mm",))


def test_a_voltage_is_found_and_never_set_as_a_size():
    world = _electric(load_world("small"))
    rule = [WhereArg(attribute="voltage", comparison="is", value="16 kV")]
    _, artifact = find(world, where=rule)
    assert world["codes"]["s07"] in artifact["found"]["ids"]
    [said] = artifact["found"]["settings"]
    assert said["setting"].filter is None
    assert (said["setting"].fact, said["setting"].values) == ("voltage", ("16 kV",))
    [table] = next(iter(artifact["widgets"].values()))["blocks"]
    assert table["columns"] == ["Section", "Voltage", "Length"]


def test_operators_that_disagree_are_found_and_shown():
    rule = [WhereArg(attribute="operator", comparison="disagree")]
    _, artifact = find(load_world("small"), where=rule)
    assert artifact["found"]["ids"]
    [table] = next(iter(artifact["widgets"].values()))["blocks"]
    assert table["columns"] == ["Section", "Operator", "Length"]
    assert [row[1] for row in table["rows"]] == ["Sample Gas Co."]


def _electric(world):
    text = json.dumps(world)
    text = text.replace('"network": "gas"', '"network": "electric"')
    text = text.replace('"attribute_key": "diameter"', '"attribute_key": "voltage"')
    text = text.replace('"value_unit": "in"', '"value_unit": "kV"')
    return json.loads(text)


@pytest.mark.parametrize(
    "rule",
    [
        {"lacking": "owner"},
        {"where": [WhereArg(attribute="owner", comparison="unknown")]},
        {"where": [WhereArg(attribute="owner", comparison="is", value="Example Pipe Line Co.")]},
    ],
)
def test_how_many_draws_no_table_and_keeps_the_set(rule):
    tool = bound_tools(FakeStore(load_world("small")).client())[5]
    _, which = tool.func(**rule)
    content, many = tool.func(**rule, count_only=True)
    assert "widgets" in which and "widgets" not in many
    assert "display" not in json.loads(content)
    assert many["found"]["ids"] == which["found"]["ids"]


def test_a_gap_is_the_same_set_by_either_rule_and_says_what_is_only_proposed():
    tool = bound_tools(FakeStore(load_world("small")).client())[5]
    _, lacking = tool.func(lacking="owner")
    _, unknown = tool.func(where=[WhereArg(attribute="owner", comparison="unknown")])
    assert set(lacking["found"]["ids"]) == set(unknown["found"]["ids"])
    for found in (lacking, unknown):
        text = found["worked_out"][0]["text"]
        assert text.endswith("1 of them has a proposed owner, not decided yet.")


def test_a_gap_with_nothing_proposed_says_nothing_of_it():
    text, _ = find(load_world("small"), lacking="operator")
    assert "proposed" not in text


def test_which_sections_match_a_plain_rule_come_as_a_table_that_selects_them():
    tool = bound_tools(FakeStore(load_world("small")).client())[5]
    content, artifact = tool.func(state="Oklahoma")
    [widget] = artifact["widgets"].values()
    assert widget["title"] == "Sections in Oklahoma"
    assert widget["sets"]["select"] == artifact["found"]["ids"]
    assert "appears automatically" in json.loads(content)["display"]


@pytest.mark.parametrize("rule", [{}, {"state": "Nevada"}, {"state": "Oklahoma", "then": "select"}])
def test_no_rule_nothing_found_or_a_change_to_the_screen_has_no_table(rule):
    tool = bound_tools(FakeStore(load_world("small")).client())[5]
    _, artifact = tool.func(**rule)
    assert "widgets" not in artifact
