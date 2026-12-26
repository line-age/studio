"""Store's rules for a value, as the Agent checks them before sending a proposal. The rules
file is store's registry; Studio's frontend reads the same file. All data is invented."""

import re

import httpx
import pytest

from evals.world import FakeStore
from evals.world import load_world as load_small
from src.agent.graph import build_graph
from src.clients import store_writer, value_rules
from src.clients.store_client import StoreError
from tests.support import recording, studio_message
from tests.unit.test_pipeline import load_world

CITED = {"citations": [{"citation": "page", "role": "states"}]}


def claim(**value):
    return {"ref": "claim", "feature": "s-1", **CITED, **value}


def test_the_rules_are_stores_registry():
    assert value_rules.RULES["diameter"]["units"] == ["in", "mm"]
    assert value_rules.RULES["diameter"]["min_value"] == 0
    assert "operational" in value_rules.RULES["status"]["enum_values"]


@pytest.mark.parametrize(
    "value",
    [
        {"attribute": "diameter", "value_num": 12, "value_unit": "in"},
        {"attribute": "diameter", "value_num": 610, "value_unit": "mm"},
        {"attribute": "owner", "value_text": "Alder Gas Co."},
        {"attribute": "status", "value_text": "operational"},
    ],
)
def test_a_claim_store_takes_passes(value):
    value_rules.check_claim(claim(**value), kind="section", network="gas")


@pytest.mark.parametrize(
    ("value", "words"),
    [
        ({"attribute": "diameter", "value_num": 12}, "diameter needs a unit, one of (in, mm)"),
        ({"attribute": "diameter", "value_num": 12, "value_unit": "ft"}, "needs a unit"),
        (
            {"attribute": "diameter", "value_num": 0, "value_unit": "in"},
            "diameter must be more than 0",
        ),
        ({"attribute": "diameter", "value_num": -4, "value_unit": "in"}, "must be more than 0"),
        ({"attribute": "status", "value_text": "abandoned-ish"}, "is not a value of status"),
        ({"attribute": "owner"}, "owner needs a text value"),
        ({"attribute": "colour", "value_text": "red"}, "colour is not an attribute store knows"),
    ],
)
def test_a_claim_store_refuses_is_refused_in_its_words(value, words):
    with pytest.raises(value_rules.RuleError, match=re.escape(words)):
        value_rules.check_claim(claim(**value))


def test_kind_and_network_are_checked_when_known():
    with pytest.raises(value_rules.RuleError, match="does not apply to a line"):
        value_rules.check_claim(
            claim(attribute="diameter", value_num=12, value_unit="in"), kind="line"
        )
    with pytest.raises(value_rules.RuleError, match="the electric network"):
        value_rules.check_claim(
            claim(attribute="diameter", value_num=12, value_unit="in"), network="electric"
        )


def test_a_bundle_store_would_refuse_is_never_sent():
    sent = []
    client = store_writer.ProposalClient(
        "http://127.0.0.1:1",
        "lgt_test",
        transport=httpx.MockTransport(
            lambda r: sent.append(r) or httpx.Response(200, json={"ids": {}})
        ),
    )
    bad = {"claims": [claim(attribute="diameter", value_num=12)]}
    with pytest.raises(StoreError) as caught:
        client.propose(bad)
    assert caught.value.kind == "bad_request"
    assert "needs a unit" in caught.value.detail
    assert sent == []
    client.propose({"claims": [claim(attribute="diameter", value_num=12, value_unit="in")]})
    assert len(sent) == 1


def test_every_finding_the_agent_proposes_passes_the_rules():
    from tests.unit.test_cite import Chat as CiteChat
    from tests.unit.test_cite import request

    world = load_world("small")
    s01 = world["codes"]["s01"]
    for attribute in ("owner", "status"):
        chat = CiteChat(world, request(s01, attribute=attribute, places=["Sampleton"]))
        chat.ask("Find it, through Sampleton.", [s01])
        chat.ask("Propose F1", action={"kind": "propose", "finding": "F1"})
        [bundle] = chat.writer.bundles
        value_rules.check_bundle(bundle)


# Typed text, read as Studio's Edit window reads it (frontend/src/data/edit-rules.ts).


def test_typed_text_is_trimmed_and_an_empty_one_refused():
    assert value_rules.read_typed("owner", "  Example Gas Co. ") == {
        "value_text": "Example Gas Co."
    }
    with pytest.raises(value_rules.RuleError, match="Give a value."):
        value_rules.read_typed("owner", "   ")


def test_a_typed_quantity_says_what_is_wrong_in_studios_words():
    assert value_rules.read_typed("diameter", "12 in") == {"value_num": 12.0, "value_unit": "in"}
    for text, words in [
        ("about 12", "Give a number and a unit, like 12 in."),
        ("12", "Give the unit: in or mm."),
        ("0 in", "Must be more than 0."),
        ("-4 in", "Must be more than 0."),
    ]:
        with pytest.raises(value_rules.RuleError) as raised:
            value_rules.read_typed("diameter", text)
        assert str(raised.value) == words, text


def test_a_quantity_with_no_unit_is_a_number_alone():
    assert value_rules.read_typed("gauge", "3") == {"value_num": 3.0, "value_unit": None}
    with pytest.raises(value_rules.RuleError, match=r"^Give a number, like 12\.$"):
        value_rules.read_typed("gauge", "wide")


def test_only_text_and_quantities_are_typed():
    for key in ("route", "no_such_attribute"):
        with pytest.raises(value_rules.RuleError, match="is not typed"):
            value_rules.read_typed(key, "anything")


def test_each_limit_sits_only_on_its_own_value_type():
    # check_claim applies a limit wherever the rule has one: enum words only on an enum,
    # units and a lower bound only on a quantity.
    for rule in value_rules.RULES.values():
        assert (rule["enum_values"] is not None) == (rule["value_type"] == "enum"), rule["key"]
        if rule["value_type"] != "quantity":
            assert rule["units"] is None and rule["min_value"] is None, rule["key"]


@pytest.mark.parametrize(
    ("network", "facts"),
    [
        ("gas", ("name", "owner", "operator", "diameter")),
        ("electric", ("name", "owner", "operator", "voltage")),
        ("road", ("name", "owner", "operator", "gauge", "lanes")),
        (None, ("name", "owner", "operator", "diameter", "voltage", "gauge", "lanes")),
    ],
)
def test_the_facts_a_source_states_are_the_networks_own(network, facts):
    assert value_rules.stated_facts(network) == facts


@pytest.mark.parametrize(
    ("network", "has", "never"),
    [
        (
            "gas",
            ["owner (words)", "operator (words)", "diameter (a number with its unit: in or mm)"],
            "voltage",
        ),
        ("electric", ["owner (words)", "voltage (a number with its unit: kV)"], "diameter"),
        ("road", ["gauge (a number)", "lanes (a number)"], "diameter"),
    ],
)
def test_the_model_is_told_the_facts_of_its_own_network_only(network, has, never):
    line = value_rules.facts_line(network)
    assert f"({network})" in line
    assert all(fact in line for fact in has)
    assert never not in line
    assert "status" not in line and "route" not in line


def test_every_question_tells_the_model_its_networks_facts():
    model = recording({"statements": [{"kind": "greeting", "text": "", "refs": []}]})
    store = FakeStore(load_small("small")).client()
    graph = build_graph(store=store, model=model, cite=None, writer=None)
    words = "Which are over 100 kV?"
    question = {"words": words, "network": "electric"}
    graph.invoke({"messages": [studio_message(words, question, id="q1")]})
    prompt = model.sent[0].rpartition(words)[2]
    assert value_rules.facts_line("electric") in prompt
    assert "diameter" not in prompt
