import json

import pytest

from src.cite.schemas import Fact
from src.clients import store_writer, value_rules
from src.clients.value_rules import RULES, found_value, stated_facts
from src.flows.cite_flow import held_in_store
from src.flows.cite_networks import CITE_FACTS, described, facts_named, said_list, searchable


def record(key, value, normalized):
    return {
        "store_key": key,
        "normalized": normalized,
        "date_sense": "none",
        "document": "https://example.org/issue",
        "finding": {
            "handle": "F1",
            "section_id": "s",
            "attribute": key,
            "value": value,
            "title": "Example Gas Journal",
            "quote": "words",
            "url": "https://example.org/issue/1",
            "date": "1930-01-04",
            "source": "Our journals",
        },
    }


OPERATOR = record("operator", "Example Gas Co.", {"words": "example gas"})
VOLTAGE = record("voltage", "138 kv.", {"number": 138.0, "unit": "kV"})


def test_every_stated_fact_of_a_network_can_be_searched_with_nothing_written_for_it():
    assert set(stated_facts("gas")) <= set(searchable("gas"))
    assert searchable("gas")[: len(CITE_FACTS)] == tuple(CITE_FACTS)
    assert searchable("electric") == ()


def test_an_attribute_added_to_the_rules_is_searchable_and_described(monkeypatch):
    rule = {**RULES["diameter"], "key": "wall_thickness", "units": ["mm"]}
    monkeypatch.setitem(value_rules.RULES, "wall_thickness", rule)
    assert "wall_thickness" in searchable("gas")
    fact = Fact.model_validate(described("wall_thickness"))
    assert (fact.kind, list(fact.units)) == ("number", ["mm"])
    assert "wall thickness" in fact.means


@pytest.mark.parametrize(
    ("words", "keys"),
    [
        ("Find owner or operator for this section", ["owner", "operator"]),
        ("Who operated it?", ["operator"]),
        ("What was the line called?", ["name"]),
        ("Find the size and when it was built", ["diameter", "status"]),
        ("Find something", []),
    ],
)
def test_the_facts_a_message_names(words, keys):
    assert facts_named(words, "gas") == keys


def test_facts_are_said_as_a_list():
    assert said_list(["operator"]) == "the operator"
    assert said_list(["owner", "operator", "status"]) == (
        "the owner, the operator and when it was built"
    )


@pytest.mark.parametrize(
    ("found", "value"),
    [
        (OPERATOR, {"value_text": "Example Gas Co."}),
        (VOLTAGE, {"value_num": 138.0, "value_unit": "kV"}),
        (record("diameter", "10-in.", {"inches": 10}), {"value_num": 10.0, "value_unit": "in"}),
        (record("station_kind", "a pump", {"choice": "pump"}), {"value_text": "pump"}),
    ],
)
def test_a_finding_is_written_as_store_holds_that_kind_of_value(found, value):
    assert found_value(found) == value
    [claim] = store_writer.bundle(found, "s")["claims"]
    value_rules.check_claim(claim)
    assert claim["start_latest"] == "1930-01-04"
    assert json.dumps(claim)


@pytest.mark.parametrize(
    ("found", "claim", "held"),
    [
        (OPERATOR, {"attribute_key": "operator", "value_text": "The Example Gas Company"}, True),
        (OPERATOR, {"attribute_key": "operator", "value_text": "Other Gas Co."}, False),
        (OPERATOR, {"attribute_key": "owner", "value_text": "Example Gas Co."}, False),
        (VOLTAGE, {"attribute_key": "voltage", "value_num": 138, "value_unit": "kV"}, True),
        (VOLTAGE, {"attribute_key": "voltage", "value_num": 66, "value_unit": "kV"}, False),
        (VOLTAGE, {"attribute_key": "voltage", "value_num": None}, False),
    ],
)
def test_a_value_store_already_holds_is_seen_whatever_the_attribute(found, claim, held):
    assert (held_in_store(found, [{"claims": [claim]}]) is claim) is held
