"""One network for everything (plan 2026-12-06-003, phase 1): no read made for a question
returns another network's section. The invented world gets an oil twin of every section
and pipeline, drawn on the same lines with ids of its own; asked in natural gas, every
read across the network must come out as it does with no twins at all."""

import json
import re
import uuid

import pytest

from evals.world import FakeStore, load_world
from src.worked_out import context
from tests.support import bound_tools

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
