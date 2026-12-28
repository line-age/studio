"""The Agent's side of R10: each search sends the drawn line and where its towns lie, and
a finding cite found to be about another line is shown as a lead with that reason,
never offered to Propose."""

import pytest

from evals import world as fake_cite
from evals.world import load_world
from src.flows import cite_flow
from src.flows.cite_result import CiteResult
from tests.unit.test_cite import Chat, request


@pytest.fixture
def world():
    return load_world("small")


def test_a_search_sends_the_drawn_line_and_the_towns_the_person_gave(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, request(s01, places=["Sampleton"]))
    chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    [sent] = chat.cite.inputs
    assert sent["line"] and all(len(point) == 2 for line in sent["line"] for point in line)
    assert [(f["name"], f["role"]) for f in sent["place_facts"]] == [("Sampleton", "given")]


def test_towns_found_along_the_line_say_whether_they_are_at_an_end_or_passed(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, request(s01))
    chat.ask("Find who owned it.", [s01])
    [sent] = chat.cite.inputs
    facts = sent["place_facts"]
    assert [f["name"] for f in facts] == sent["places"]
    assert {f["role"] for f in facts} <= {"end", "passed"}
    assert all(f["metres"] is not None for f in facts)


def test_a_finding_about_another_line_is_a_lead_with_its_reason_and_cannot_be_proposed():
    section = {"section_id": "s", "places": ["Sampleton"], "attributes": ["Ownership"]}
    page = fake_cite.citation(3, "1931-02-19", "64", "A line between Aville and Btown.")
    why = "the passage is about a line between Aville and Btown; the nearer of the two is 40 km"
    owner = fake_cite.claim("Ownership", "A Co.", {"owner": "a"}, page, flags={"other_line": why})
    result = CiteResult.model_validate(fake_cite.result(section, [owner], [page]))
    [record] = cite_flow.findings_of(result, "s", 1)
    finding = record["finding"]
    assert finding["lead"] and not finding["proposable"]
    assert finding["not_proposable"] == why


def test_a_section_with_no_drawn_line_sends_neither_and_a_town_not_placed_has_no_distance():
    from src.flows import cite_input
    from src.worked_out.context import Editions

    world = load_world("small")
    feature = world["features"][world["codes"]["s01"]]
    ask = cite_input.CiteAsk(feature["id"], ["owner"], ["Nowhere Junction"])
    no_route = {
        **feature,
        "claims": [c for c in feature["claims"] if c["attribute_key"] != "route"],
    }
    sent = cite_input.build(ask, no_route, [], None, Editions([], complete=False))
    assert "line" not in sent and "place_facts" not in sent
    sent = cite_input.build(ask, feature, [], None, Editions([], complete=False))
    assert sent["place_facts"] == [
        {"name": "Nowhere Junction", "metres": None, "role": "given", "state": None}
    ]
