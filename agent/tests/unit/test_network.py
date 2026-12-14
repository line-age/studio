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
from src.worked_out import network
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
    {"in_pipeline": True},
    {"in_pipeline": False},
    {"proposal_waiting": True},
    {"lacking": "diameter", "state": "Arkansas"},
    {"lacking": "owner", "first_shown": 1938, "in_pipeline": False},
    {"diameter": "20 in"},
    {"diameter": "16"},
    {"end": "proposed"},
    {"end": "no_longer_shown"},
    {"longer_than_km": 76},
    {"shorter_than_km": 50},
    {"diameter": "20 in", "state": "Oklahoma", "longer_than_km": 10},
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


@pytest.mark.parametrize("rules", RULES, ids=lambda r: ",".join(r) or "none")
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
    text, artifact = find(load_world("wide"), lacking="owner")
    assert " The first 10 are: " in text and len(artifact["worked_out"][0]["rests_on"]) == 10


def test_none_and_one_are_said_plainly():
    world = load_world("small")
    assert find(world, first_shown=1800)[0] == (
        "Sections first shown on the 1800 map: 0 of the 20 in the network."
    )
    text, _ = find(world, state="Colorado", in_pipeline=True)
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
    assert pipelines(world, lacking="diameter")[1] == {}


def test_a_diameter_is_taken_as_a_person_writes_it():
    from src.worked_out import network

    for said in ("31", "31 in", "31-inch", "31 inches", '31"', " 31 in. "):
        assert network.diameter_named(said) == "31 in", said
    assert network.diameter_named("big") is None
    world = load_world("small")
    assert find(world, diameter="big") == ('Give the diameter in inches, as "31 in".', {})
    assert find(world, end="gone")[1] == {}


def test_a_wrong_count_by_diameter_end_or_length_is_caught():
    world = load_world("small")
    for rules in ({"diameter": "20 in"}, {"end": "proposed"}, {"longer_than_km": 76}):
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


# A section's size, as store lists it ---------------------------------------------------------


def found_row(**properties):
    row = {
        "row_id": "s",
        "section_id": "s",
        "label": "Example",
        "time_start": None,
        "line_id": None,
        "has_candidates": False,
        "end_status": None,
        **properties,
    }
    return network.Found("s", [{"properties": row, "geometry": None}])


def sized(n, unit):
    return {
        "claim_id": f"{n}{unit}",
        "value_text": None,
        "value_num": n,
        "value_unit": unit,
        "valid_edtf": None,
        "inherited_from": None,
    }


def test_one_size_is_read_as_inches_and_found_by_it():
    s = found_row(diameter=16, diameter_unit="in", diameter_conflict=False)
    assert (s.diameters, s.sizes_disagree) == ({"16 in"}, False)


def test_sizes_that_disagree_are_said_so_not_unknown():
    s = found_row(diameter=None, diameter_unit=None, diameter_conflict=True)
    assert (s.diameters, s.sizes_disagree) == (set(), True)


def test_sizes_that_disagree_are_found_by_the_one_the_row_shows():
    # Store's order, newest written first: the row shows 18 in, never the older 31 in.
    s = found_row(
        diameter=None,
        diameter_unit=None,
        diameter_conflict=True,
        accepted={"diameter": [sized(18, "in"), sized(18, "in"), sized(31, "in")]},
        candidates={},
    )
    assert s.diameters == {"18 in"}


def test_a_size_in_another_unit_is_found_as_the_row_words_it():
    s = found_row(
        diameter=None,
        diameter_unit=None,
        diameter_conflict=True,
        accepted={"diameter": [sized(787.4, "mm"), sized(30, "in")]},
        candidates={},
    )
    assert s.diameters == {"787.4 mm"}


def test_no_size_is_unknown():
    s = found_row(diameter=None, diameter_unit=None, diameter_conflict=False)
    assert (s.diameters, s.sizes_disagree) == (set(), False)


def test_a_size_search_asks_for_the_summary():
    store = FakeStore(load_world("small"))
    tool = bound_tools(store.client())[5]
    tool.func(diameter="16 in")
    assert any("include=summary" in r for r in store.requests if r.startswith("/sections"))


def test_a_section_whose_sizes_disagree_is_found_by_the_size_that_holds_only():
    # s07: 16 in on the 1938 map, 20 in in a 1930 journal. The later holds, as its row shows.
    world = load_world("small")
    s07 = world["codes"]["s07"]
    for size, found in (("16 in", True), ("20 in", False)):
        _, artifact = find(world, diameter=size)
        assert (s07 in artifact["worked_out"][0]["rests_on"]) is found, size
