"""One network for everything (plan 2026-12-06-003, phase 1): no read made for a question
returns another network's section. The invented world gets an oil twin of every section
and pipeline, drawn on the same lines with ids of its own; asked in natural gas, every
read across the network must come out as it does with no twins at all."""

import json
import re
import uuid

import pytest

from evals.world import FakeStore, load_world
from src.flows.cite_flow import CITE_LINES
from src.worked_out import context
from tests.support import bound_tools
from tests.unit.test_cite import Chat, offered, request

_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")


def with_oil_twins(world: dict) -> tuple[dict, set[str]]:
    """The world with an oil twin of each section, pipeline and link; and the twins' ids."""
    plain = json.dumps({k: world[k] for k in ("sections", "features", "links")})
    twins: set[str] = set()

    def twin(match: re.Match) -> str:
        new = str(uuid.uuid5(uuid.NAMESPACE_URL, f"oil-twin:{match.group(0)}"))
        twins.add(new)
        return new

    oil = json.loads(_UUID.sub(twin, plain).replace('"network": "gas"', '"network": "oil"'))
    out = json.loads(json.dumps(world))
    out["sections"] += oil["sections"]
    out["features"] |= oil["features"]
    out["links"] += oil["links"]
    return out, twins


@pytest.fixture(scope="module", params=["small", "wide"])
def worlds(request):
    plain = load_world(request.param)
    twinned, twins = with_oil_twins(plain)
    return plain, twinned, twins


def _find(world, tool_index, **rules):
    tool = bound_tools(FakeStore(world).client(), network="gas")[tool_index]
    return tool.func(**rules)


def test_the_twins_are_there_to_be_found(worlds):
    # Without this, every test below would pass on a world with no other network.
    _, twinned, twins = worlds
    rows = FakeStore(twinned).client().sections(network="oil").rows
    assert rows and {r["properties"]["section_id"] for r in rows} <= twins


@pytest.mark.parametrize(
    "rules", [{}, {"lacking": "owner"}, {"in_pipeline": False}, {"near": "Moffat, Colorado"}]
)
def test_sections_across_the_network_are_the_gas_ones_only(worlds, rules):
    plain, twinned, _ = worlds
    assert _find(twinned, 5, **rules) == _find(plain, 5, **rules)


@pytest.mark.parametrize("rules", [{}, {"lacking": "owner"}, {"proposed_only": True}])
def test_pipelines_across_the_network_are_the_gas_ones_only(worlds, rules):
    plain, twinned, _ = worlds
    assert _find(twinned, 6, **rules) == _find(plain, 6, **rules)


def test_what_touches_a_section_and_what_is_near_it_are_in_its_network(worlds):
    plain, twinned, twins = worlds
    before, after = FakeStore(plain).client(), FakeStore(twinned).client()
    for row in plain["sections"]:
        sid = row["properties"]["section_id"]
        feature = after.feature(sid)
        touching = context.find_neighbours(after, feature)
        near = context.find_nearby(after, feature)
        assert not {i for i, *_ in touching.found} & twins
        assert not {i for i, _ in near.found} & twins
        assert touching.found == context.find_neighbours(before, before.feature(sid)).found
        assert near.found == context.find_nearby(before, before.feature(sid)).found


# cite searches a network only as its entry says (src/flows/cite_networks.py).


def drawn_in(world: dict, network: str) -> str:
    """s01, moved into `network`: its feature and its rows."""
    s01 = world["codes"]["s01"]
    world["features"][s01]["network"] = network
    for row in world["sections"]:
        if row["properties"]["section_id"] == s01:
            row["properties"]["network"] = network
    return s01


def test_a_section_in_a_network_cite_does_not_search_gets_a_line_and_no_search():
    world = load_world("small")
    s01 = drawn_in(world, "electric")
    chat = Chat(world, request(s01, places=["Sampleton"]), network="electric")
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    assert offered(out) is None
    assert [s["text"] for s in out["answer"]["statements"]] == [CITE_LINES["network_not_searched"]]
    assert chat.cite.inputs == []


@pytest.mark.parametrize(("network", "carries"), [("gas", "natural gas"), ("oil", "crude oil")])
def test_a_section_in_a_network_cite_searches_is_searched_as_its_network(network, carries):
    world = load_world("small")
    s01 = drawn_in(world, network)
    chat = Chat(world, request(s01, places=["Sampleton"]), network=network)
    chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    assert [i["line_type"] for i in chat.cite.inputs] == [carries]


@pytest.mark.parametrize(("network", "carries"), [("gas", "natural gas"), ("oil", "crude oil")])
def test_the_search_card_says_what_cite_is_told_the_line_carries(network, carries):
    # Figma section 34, board B: the card's Network row reads what cite is sent.
    world = load_world("small")
    s01 = drawn_in(world, network)
    chat = Chat(world, request(s01, places=["Sampleton"]), network=network)
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    assert out["offer"]["search"]["line_type"] == carries
    assert [i["line_type"] for i in chat.cite.inputs] == [carries]


@pytest.mark.parametrize(
    "design",
    [
        {"show_as": ["bars"], "group_by": "owner"},
        {"show_as": ["bars"], "group_by": "edition"},
        {"show_as": ["donut"], "group_by": "known:diameter", "measure": "km"},
    ],
)
def test_drawings_of_the_network_are_of_the_gas_ones_only(worlds, design):
    plain, twinned, _ = worlds

    def drawn(world):
        tools = {t.name: t for t in bound_tools(FakeStore(world).client(), network="gas")}
        return tools["show"].func(data="network", **design)

    assert drawn(twinned) == drawn(plain)
