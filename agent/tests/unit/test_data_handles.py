"""Every set a tool finds or reads is kept for `show` under a D handle, named in what the
model reads (plan 2026-12-15-001, U2). On the invented small world."""

import json
from copy import deepcopy

import pytest

from evals.world import FakeStore, load_world
from src.answer.render import short_id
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

    said, _ = t["find_lines"].func()

    kept = context.data[json.loads(said)["data"]]
    assert kept.kind == "pipelines" and kept.about == "pipelines in the network"
    assert set(kept.ids) == {world["codes"]["l01"], world["codes"]["l02"]}
    assert set(kept.features) == set(kept.ids)


def test_a_pipeline_read_alone_and_its_sections_are_two_sets(world):
    context, t = tools(world)
    l01 = world["codes"]["l01"]

    one, _ = t["read_feature"].func(l01)
    members, artifact = t["line_sections"].func(l01)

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


@pytest.mark.parametrize("tool", ["read_feature", "read_context"])
@pytest.mark.parametrize("label", [None, "Section Alder", "Pipeline Alder", "Line Alder"])
def test_a_read_accepts_the_listed_section_name(world, tool, label):
    world = deepcopy(world)
    sid = world["codes"]["s01"]
    world["features"][sid]["label"] = label
    for row in world["sections"]:
        if row["properties"]["section_id"] == sid:
            row["properties"]["label"] = label
    _, t = tools(world)

    t["find_sections"].func()
    short = short_id(sid)
    displayed = label or f"section {short}"
    _, artifact = t[tool].func(displayed)

    assert artifact["features"][0]["id"] == sid
    aliases = [sid.upper(), displayed.upper(), short, f"pipeline {short}", f"line {short}"]
    for alias in aliases:
        _, artifact = t[tool].func(alias)
        assert artifact == {"repeat": True}


def test_a_context_read_can_use_a_section_name_kept_by_read_feature(world):
    _, t = tools(world)
    sid = world["codes"]["s02"]
    t["read_feature"].func(sid)

    _, artifact = t["read_context"].func("Sampletown lateral")

    assert artifact["context_of"] == sid


@pytest.mark.parametrize("tool", ["read_feature", "read_context"])
def test_a_read_distinguishes_an_unresolved_name_from_an_absent_uuid(world, tool):
    context, t = tools(world)
    absent = "00000000-0000-0000-0000-ffffffffffff"

    unresolved, artifact = t[tool].func("no-such-id")
    assert "Supply its feature UUID" in unresolved
    assert artifact == {"unresolved_feature": "no-such-id"}

    missing, artifact = t[tool].func(absent)
    assert missing == f"Store has no feature with the id {absent}."
    assert artifact == {"not_found": absent}
    assert context.data == {}
