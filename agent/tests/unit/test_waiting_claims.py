"""The claims waiting for review, one by one (plan 2026-12-18-001, review F6), on the
invented world: s03 has an owner a tool proposed; s04's was rejected, so it does not
wait."""

import json

import pytest

from evals.world import load_world
from tests.unit.test_show import tools


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def test_lists_each_claim_waiting_with_what_holds_now_and_who_found_it(world):
    _, t = tools(world)
    said, artifact = t["waiting_claims"].func()
    view = json.loads(said)
    owners = [c for c in view["claims"] if c["fact"] == "owner"]
    assert view["waiting"] == len(view["claims"]) >= 1
    assert owners and owners[0]["now"] == "Unknown"
    assert owners[0]["found_by"] == "example-cite"
    assert owners[0]["claim"].startswith("C")
    assert owners[0]["source"]
    assert artifact["features"], "the claims it names are grounded in what it read"


def test_lists_the_waiting_claims_of_a_set_a_tool_found(world):
    _, t = tools(world)
    found, _ = t["find_sections"].func(proposal_waiting=True)
    handle = json.loads(found)["data"]
    view = json.loads(t["waiting_claims"].func(set_handle=handle)[0])
    assert view["waiting"] >= 1


def test_refuses_a_handle_it_was_not_given(world):
    _, t = tools(world)
    said, artifact = t["waiting_claims"].func(set_handle="D9")
    assert said.startswith("D9 is not a set of sections") and artifact == {}


def test_nothing_waits_in_a_set_with_no_proposal(world):
    _, t = tools(world)
    found, _ = t["find_sections"].func(state="Kansas")
    handle = json.loads(found)["data"]
    view = json.loads(t["waiting_claims"].func(set_handle=handle)[0])
    assert view == {"waiting": 0, "claims": []}


def test_a_section_waits_as_studio_counts_it_a_cited_candidate_with_a_value():
    from src.worked_out.network import Found

    def row(**more):
        return {"properties": {"label": "A", "has_candidates": True, **more}}

    # Only an uncited candidate: store's has_candidates says yes; the summary says no.
    assert Found("s", [row(candidates={})]).waiting is False
    assert Found("s", [row(candidates={"owner": 1})]).waiting is True
    # Without the summary, has_candidates is all there is.
    assert Found("s", [row()]).waiting is True


def test_draws_a_table_of_what_waits_that_selects_its_sections(world):
    _, t = tools(world)
    said, artifact = t["waiting_claims"].func()
    view = json.loads(said)
    [(handle, widget)] = artifact["widgets"].items()
    [table] = widget["blocks"]
    assert view["worked_out"][0]["handle"] == handle
    assert table["columns"] == ["Section", "Fact", "Now", "Proposed"]
    assert len(table["rows"]) == min(view["waiting"], 8)
    assert [r[3] for r in table["rows"]] == [c["proposed"] for c in view["claims"][:8]]
    assert None in {r[2] for r in table["rows"]}
    assert world["codes"]["s03"] in widget["sets"]["select"]


def test_nothing_waiting_draws_nothing(world):
    _, t = tools(world)
    found, _ = t["find_sections"].func(state="Kansas")
    _, artifact = t["waiting_claims"].func(set_handle=json.loads(found)["data"])
    assert "widgets" not in artifact


def test_past_the_sections_it_reads_it_says_there_are_more(world, monkeypatch):
    from src.tools import waiting

    monkeypatch.setattr(waiting, "SECTIONS", 1)
    _, t = tools(world)
    said, artifact = t["waiting_claims"].func()
    [widget] = artifact["widgets"].values()
    assert "Only the first 1 of " in said and "so there are more" in said
    assert "the first 1 of " in widget["source"]
