"""The search card's reasons: why a search reads the years it does, and who ruled out
each value it is told is not the answer. Code's, from store's reads; never sent to cite."""

import pytest

from evals.world import load_world
from src.flows import cite_input
from src.worked_out.context import Editions
from tests.unit.test_cite import Chat, request


@pytest.fixture
def world():
    return load_world("small")


def section(world, *extra_claims):
    feature = world["features"][world["codes"]["s01"]]
    return {**feature, "claims": [*feature["claims"], *extra_claims]}


def rejected_owner(feature, value):
    some = next(c for c in feature["claims"] if c["attribute_key"] == "status")
    return {
        **some,
        "id": "rejected-owner",
        "attribute_key": "owner",
        "status": "rejected",
        "value_text": value,
        "value_json": None,
        "citations": [],
    }


def test_the_years_are_between_the_last_map_without_the_line_and_the_first_with_it(world):
    feature = section(world)
    ask = cite_input.CiteAsk(feature["id"], ["owner"], ["Sampleton"])
    why = cite_input.reasons(ask, feature, [], Editions([1922, 1926, 1932], complete=True))
    assert why.years == {"kind": "maps", "first": 1932, "without": 1926}


def test_with_no_earlier_map_or_a_cut_off_list_the_years_are_open(world):
    feature = section(world)
    ask = cite_input.CiteAsk(feature["id"], ["owner"], ["Sampleton"])
    for editions in (Editions([1932], complete=True), Editions([1926, 1932], complete=False)):
        assert cite_input.reasons(ask, feature, [], editions).years == {
            "kind": "open",
            "first": 1932,
        }


def test_the_persons_years_are_kept_as_asked_before_any_cut(world):
    feature = section(world)
    ask = cite_input.CiteAsk(feature["id"], ["owner"], ["Sampleton"], years=(1925, 1932))
    why = cite_input.reasons(ask, feature, [], Editions([1926, 1932], complete=True))
    assert why.years == {"kind": "asked", "first": 1932, "asked": [1925, 1932]}


def test_a_value_store_rejected_and_one_the_person_turned_down_each_say_who(world):
    feature = section(world)
    feature = section(world, rejected_owner(feature, "Tolland Gas Co."))
    ask = cite_input.CiteAsk(
        feature["id"],
        ["owner"],
        ["Sampleton"],
        ruled_out=[("owner", "Guessed Gas Co."), ("owner", "Tolland Gas Co.")],
    )
    why = cite_input.reasons(ask, feature, [], Editions([], complete=False))
    assert why.ruled_out == [
        {"attribute": "owner", "value": "Tolland Gas Co.", "by": "rejected"},
        {"attribute": "owner", "value": "Guessed Gas Co.", "by": "asked"},
    ]


def test_with_no_printing_there_are_no_reasons_either(world):
    feature = section(world)
    bare = {**feature, "claims": [c for c in feature["claims"] if c["attribute_key"] != "status"]}
    ask = cite_input.CiteAsk(feature["id"], ["owner"], ["Sampleton"])
    with pytest.raises(cite_input.NoEdition):
        cite_input.reasons(ask, bare, [], Editions([], complete=False))


def test_the_offer_says_why_and_cite_is_sent_none_of_it(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, request(s01, places=["Sampleton"], ruled_out=["Guessed Gas Co."]))
    out = chat.ask("Find the owner, through Sampleton, not Guessed Gas Co.", [s01])
    offer = out["offer"]["search"]
    assert offer["years_basis"] == {"kind": "maps", "first": 1932, "without": 1926, "asked": []}
    assert offer["ruled_out"] == [{"attribute": "owner", "value": "Guessed Gas Co.", "by": "asked"}]
    [sent] = chat.cite.inputs
    assert not {"years_basis", "ruled_out_by", "reasons"} & set(sent)
    assert sent["ruled_out"] == [{"attribute": "Ownership", "value": "Guessed Gas Co."}]


@pytest.mark.parametrize(
    ("network", "line_type"),
    [
        ("gas", "natural gas"),
        ("oil", "crude oil"),
        ("refined", "refined products"),
        ("electric", None),
        (None, None),
    ],
)
def test_cite_is_told_what_the_line_carries_from_its_network(world, network, line_type):
    feature = {**section(world), "network": network}
    ask = cite_input.CiteAsk(feature["id"], ["owner"], ["Sampleton"])
    sent = cite_input.build(ask, feature, [], None, Editions([1926, 1932], complete=True))
    assert sent["line_type"] == line_type
