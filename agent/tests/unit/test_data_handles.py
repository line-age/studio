"""Every set a tool finds or reads is kept for `show` under a D handle, named in what the
model reads (plan 2026-12-15-001, U2). On the invented small world."""

import json

import pytest

from evals.world import FakeStore, load_world
from src.tools.handles import Handles
from src.tools.question import QuestionContext
from tests.support import _Bound


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def tools(world):
    from src.tools import TOOLS

    context = QuestionContext(FakeStore(world).client(), Handles(), "gas")
    return context, {t.name: _Bound(t, context) for t in TOOLS}


def test_a_found_set_is_kept_whole_under_the_handle_the_model_reads(world):
    context, t = tools(world)

    said, artifact = t["find_sections"].func(lacking="owner")

    handle = json.loads(said)["data"]
    kept = context.data[handle]
    assert handle == "D1"
    assert (kept.kind, kept.ids) == ("sections", artifact["found"]["ids"])
    assert kept.about == "sections with no known owner"


def test_the_pipelines_a_rule_finds_are_kept_with_their_features(world):
    context, t = tools(world)

    said, _ = t["find_pipelines"].func()

    kept = context.data[json.loads(said)["data"]]
    assert kept.kind == "pipelines" and kept.about == "pipelines in the network"
    assert set(kept.ids) == {world["codes"]["l01"], world["codes"]["l02"]}
    assert set(kept.features) == set(kept.ids)


def test_a_pipeline_read_alone_and_its_sections_are_two_sets(world):
    context, t = tools(world)
    l01 = world["codes"]["l01"]

    one, _ = t["read_feature"].func(l01)
    members, artifact = t["pipeline_sections"].func(l01)

    pipeline = context.data[json.loads(one)["data"]]
    sections = context.data[json.loads(members)["data"]]
    assert (pipeline.kind, pipeline.ids) == ("pipelines", [l01])
    assert (sections.kind, sections.ids) == ("sections", artifact["members"])
    assert sections.about.startswith("the sections of ")


def test_sections_together_near_and_read_in_context_are_kept(world):
    context, t = tools(world)
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]

    together, _ = t["sections_together"].func([s01, s02])
    near, artifact = t["find_nearby"].func(s01)
    whole, _ = t["read_context"].func(s02)

    assert context.data[json.loads(together)["data"]].ids == [s01, s02]
    nearest = context.data[json.loads(near)["data"]]
    assert nearest.ids == [f["id"] for f in artifact["context_features"][1:]]
    assert context.data[json.loads(whole)["data"]].ids == [s02]
    assert list(context.data) == ["D1", "D2", "D3"]


def test_a_read_that_finds_nothing_keeps_nothing(world):
    context, t = tools(world)

    t["read_feature"].func("no-such-id")
    t["read_context"].func("no-such-id")

    assert context.data == {}
