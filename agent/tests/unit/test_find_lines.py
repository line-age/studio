"""Lines found by who owns them."""

import json

import pytest

from evals.world import load_world
from tests.unit.test_show import tools

COMPANY = "Example Pipe Line Co."


@pytest.fixture
def world():
    return load_world("small")


def found(world, **rule):
    _, t = tools(world)
    said, artifact = t["find_lines"].func(**rule)
    return json.loads(said), artifact


def test_finds_the_lines_a_company_owns_whatever_its_capitals(world):
    view, artifact = found(world, owner="example pipe line co.")

    assert view["worked_out"][0]["text"].startswith(
        f"Pipelines owned by {COMPANY}: 1 of the 2 in the network. It is "
    )
    assert [f["id"] for f in artifact["context_features"]] == [world["codes"]["l01"]]


def test_the_owner_that_holds_now_is_the_one_counted(world):
    line = world["features"][world["codes"]["l01"]]
    [owner] = [c for c in line["claims"] if c["attribute_key"] == "owner"]
    owner["status"] = "candidate"

    view, _ = found(world, owner=COMPANY)

    assert ": 0 of the 2" in view["worked_out"][0]["text"]


def test_an_owner_nobody_has_comes_back_with_the_names_that_are_like_it(world):
    view, artifact = found(world, owner="Pipe Line")

    assert ": 0 of the 2" in view["worked_out"][0]["text"]
    assert view["owners_like_it"] == [COMPANY]
    assert [f["id"] for f in artifact["context_features"]] == [world["codes"]["l01"]]


def test_an_owner_and_another_rule_hold_together(world):
    view, _ = found(world, owner=COMPANY, proposed_only=True)

    assert ": 0 of the 2" in view["worked_out"][0]["text"]
    assert "owners_like_it" not in view
