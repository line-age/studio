"""Counting the network into groups and finding gaps, drawn as widgets (C9: R15, R16,
R21). Code counts and builds the chart; the model only names the count's handle. On the
invented world, through the graph with a scripted model."""

import json

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.schemas import Answer
from src.answer.widgets import BarsBlock
from src.tools.network import WhereArg
from src.worked_out import context, counts, facts, network
from tests.support import bound_tools, scripted, studio_message


@pytest.fixture
def world():
    return load_world("small")


def count(world, **args):
    tool = next(t for t in bound_tools(FakeStore(world).client()) if t.name == "count_sections")
    assert tool.name == "count_sections"
    content, artifact = tool.func(**args)
    return content, artifact


def widget_of(artifact):
    [spec] = artifact["widgets"].values()
    return spec


def ask(world, calls, refs, words="How many sections are there by owner?", text=None):
    """One question through the graph: the scripted model calls `calls`, then answers
    in its own words naming `refs` (W handles). `calls` is one turn of calls, or a list
    of turns: calls in one turn run together, so which gets W1 is not fixed."""
    draft = {
        "statements": [
            {
                "kind": "answer",
                "text": text or "The network has 20 sections.",
                "refs": [
                    {"key": f"w{n}", "type": "worked_out", "id": h} for n, h in enumerate(refs)
                ],
            }
        ]
    }
    turns = calls if calls and isinstance(calls[0], list) else [calls]
    graph = build_graph(store=FakeStore(world).client(), model=scripted(*turns, draft))
    out = graph.invoke({"messages": [studio_message(words, {"words": words}, id="q1")]})
    return Answer.model_validate(out["answer"])


# What is counted ------------------------------------------------------------------------


def test_by_a_fact_each_group_is_what_the_rows_hold_now_and_unknown_is_last(world):
    _, artifact = count(world, by="owner")
    bars = widget_of(artifact)["blocks"][0]
    labels = [row["label"] for row in bars["rows"]]
    assert labels[-1] is None, "Unknown is its own bar, last"
    assert None not in labels[:-1]
    # Known groups, largest first.
    values = [row["value"] for row in bars["rows"][:-1]]
    assert values == sorted(values, reverse=True)
    # Every group is the sections whose row shows that value, as find_sections reads it.
    store = FakeStore(world).client()
    rows = network.sections_of(store.sections(summary=True).rows)
    lines = {
        i: network.accepted_by_key(f)
        for i, f in context.read_many(store, sorted({s.line_id for s in rows if s.line_id})).items()
    }
    actions = {a["id"] for a in widget_of(artifact)["actions"]}
    sets = {k: v for k, v in widget_of(artifact)["sets"].items() if k not in actions}
    for section in rows:
        held = counts.values_of(section, "owner", lines)
        for label, ids in sets.items():
            assert (section.id in ids) == (label in held or (label == "Unknown" and not held))


def test_the_unknown_group_is_every_section_find_sections_finds_with_no_known_owner(world):
    _, artifact = count(world, by="owner")
    tool = bound_tools(FakeStore(world).client())[5]
    _, found = tool.func(where=[WhereArg(attribute="owner", comparison="unknown")])
    assert sorted(widget_of(artifact)["sets"]["Unknown"]) == sorted(found["found"]["ids"])


def test_by_edition_the_bars_stand_up_oldest_first_and_say_first_shown_in(world):
    content, artifact = count(world, by="first_shown")
    spec = widget_of(artifact)
    bars = spec["blocks"][0]
    assert bars["direction"] == "up"
    years = [r["label"] for r in bars["rows"] if r["label"] is not None]
    assert years == sorted(years)
    assert sum(r["value"] for r in bars["rows"]) == 20
    assert "first shown in" in spec["source"]
    assert "the map that first shows them" in json.loads(content)["worked_out"][0]["text"]


def test_km_are_as_drawn_and_the_foot_says_so(world):
    content, artifact = count(world, by="diameter", measure="km")
    spec = widget_of(artifact)
    assert spec["blocks"][0]["unit"] == "km"
    assert "km as drawn" in spec["source"]
    assert spec["source"].startswith("From store")
    assert "Lengths are as drawn." in json.loads(content)["worked_out"][0]["text"]


def test_miles_asked_for_are_converted_by_code_and_said_in_miles(world):
    _, km = count(world, by="diameter", measure="km")
    content, artifact = count(world, by="diameter", measure="mi")
    spec, km_spec = widget_of(artifact), widget_of(km)
    assert spec["blocks"][0]["unit"] == "mi"
    assert spec["title"].startswith("Miles by")
    assert "miles as drawn" in spec["source"]
    for mile, kilo in zip(spec["blocks"][0]["rows"], km_spec["blocks"][0]["rows"], strict=True):
        assert mile["label"] == kilo["label"]
        assert abs(mile["value"] - kilo["value"] / 1.609344) <= 1
    text = json.loads(content)["worked_out"][0]["text"]
    assert " mi)" in text and " km)" not in text


def test_how_far_a_fact_is_known_is_a_donut_of_cited_proposed_and_unknown(world):
    _, artifact = count(world, by="known:diameter")
    [donut] = widget_of(artifact)["blocks"]
    assert donut["kind"] == "donut"
    assert [p["state"] for p in donut["parts"]] == ["cited", "proposed", "unknown"]
    assert sum(p["value"] for p in donut["parts"]) == 20
    assert donut["total"] == "20 sections"


def test_one_part_alone_is_a_bar_not_a_donut():
    section = network.Found("s1", [{"properties": {"section_id": "s1", "label": "A"}}])
    groups = counts.how_known([section], "owner", {})
    spec = counts.count_known([section], groups, "owner", "sections", False, lambda: "W1").widget
    assert spec.blocks[0].kind == "bars"


def test_over_editions_bands_are_the_largest_the_others_and_unknown(world):
    _, artifact = count(world, by="owner", over_editions=True)
    [area] = widget_of(artifact)["blocks"]
    assert [s["key"] for s in area["series"]] == ["kept", "others", "unknown"]
    assert [s["colour"] for s in area["series"]] == ["chart-1", "muted", "unknown"]
    # Each section is in one band; those no map shows are left out and said so.
    assert sum(sum(p["values"].values()) for p in area["points"]) <= 21


def test_a_value_shown_by_a_map_alone_is_not_a_status():
    claim = {"value_text": "operational", "shown_as_of": "1931-12-31"}
    section = network.Found(
        "s1", [{"properties": {"section_id": "s1", "accepted": {"status": [claim]}}}]
    )
    assert counts.values_of(section, "status", {}) == []


def test_sizes_that_disagree_are_counted_by_the_latest_as_the_row_shows_it():
    newer = {"value_num": 20, "value_unit": "in"}
    older = {"value_num": 16, "value_unit": "in"}
    section = network.Found(
        "s1",
        [{"properties": {"section_id": "s1", "accepted": {"diameter": [newer, older]}}}],
    )
    held = counts.values_of(section, "diameter", {})
    assert held == ["20 in"]
    assert facts.disagree("diameter", network.claims_of(section, "diameter", {}))


@pytest.mark.parametrize(
    ("args", "line"),
    [
        ({"by": "route"}, "by is first_shown"),
        ({"by": "first_shown", "over_editions": True}, "give a fact"),
        ({"by": "known:owner", "over_editions": True}, "does not go with"),
    ],
)
def test_a_count_it_cannot_make_reads_nothing_and_says_what_is_allowed(world, args, line):
    content, artifact = count(world, **args)
    assert line in content and artifact == {}


def test_a_store_that_lists_no_values_is_said_as_that(world):
    content, artifact = count(world | {"no_summary": True}, by="owner")
    assert artifact == {} and "cannot be found by a fact's value" in content


def test_known_groups_are_ordered_by_the_measure_shown(monkeypatch):
    # Two short sections of one owner, one long section of another: by sections the
    # first leads, by length the second. Unknown stays last either way.
    def section(sid: str, degrees: float) -> network.Found:
        line = {"type": "LineString", "coordinates": [[0, 0], [0, degrees]]}
        row = {"properties": {"section_id": sid, "label": sid}, "geometry": line}
        return network.Found(sid, [row])

    owner = {"a": "Alder", "b": "Alder", "c": "Birch", "d": None}
    # About 11 km each for Alder, 550 km for Birch.
    sections = [section("a", 0.1), section("b", 0.1), section("c", 5), section("d", 9)]
    monkeypatch.setattr(
        counts, "values_of", lambda s, key, lines: [owner[s.id]] if owner[s.id] else []
    )

    by_count = [g.label for g in counts.by_fact(sections, "owner", {}, "sections")]
    by_km = [g.label for g in counts.by_fact(sections, "owner", {}, "km")]
    by_mi = [g.label for g in counts.by_fact(sections, "owner", {}, "mi")]
    assert by_count == ["Alder", "Birch", None]
    assert by_km == by_mi == ["Birch", "Alder", None]


def test_a_listing_cut_off_says_there_may_be_more():
    section = network.Found("s1", [{"properties": {"section_id": "s1", "label": "A"}}])
    groups = counts.by_edition([section])
    fact = counts.count_by([section], groups, "x", "sections", True, lambda: "W1").fact
    assert fact.text.endswith("so there may be more.")


# What the chat gets ---------------------------------------------------------------------


def test_a_count_named_by_its_handle_is_drawn_under_the_answer(world):
    said = ask(world, [("count_sections", {"by": "owner"})], ["W1"])
    kinds = [s.kind for s in said.statements]
    assert kinds == ["answer", "widget"]
    widget = said.statements[1].widget
    assert widget is not None and widget.tool == "count" and widget.title == "Sections by owner"


def test_a_widget_the_answer_does_not_name_is_drawn_after_the_named_ones(world):
    # One turn each, so the owner count is W1 and the known count W2 whatever the order
    # the tests run in.
    calls = [[("count_sections", {"by": "owner"})], [("count_sections", {"by": "known:owner"})]]
    said = ask(world, calls, ["W2"], words="How many sections have a known owner?")
    assert [s.kind for s in said.statements] == ["answer", "widget", "widget"]
    titles = [s.widget.title for s in said.statements[1:] if s.widget]
    assert titles[1] == "Sections by owner", "the unnamed one comes after the named one"

    said = ask(world, [("count_sections", {"by": "owner"})], [])
    assert [s.kind for s in said.statements] == ["answer", "widget"]


def test_the_same_count_asked_several_times_is_drawn_once(world):
    # Live: "How much of the network has a cited owner?" drew one donut four times.
    known = [("count_sections", {"by": "known:owner"})]
    said = ask(world, [known, known, known], ["W3", "W1"])
    assert [s.kind for s in said.statements] == ["answer", "widget"]


def test_gaps_unnamed_still_come_as_their_table(world):
    said = ask(
        world,
        [("find_sections", {"lacking": "owner"})],
        [],
        words="Which sections have no owner?",
        text="11 of the 20 sections have no known owner.",
    )
    assert [s.kind for s in said.statements] == ["answer", "widget"]
    widget = said.statements[1].widget
    assert widget is not None and widget.blocks[0].kind == "table"


def test_gaps_told_to_be_selected_are_selected_and_come_with_their_table(world):
    said = ask(
        world,
        [("find_sections", {"lacking": "owner", "then": "select"})],
        [],
        words="Select the sections with no owner",
    )
    assert [s.kind for s in said.statements] == ["view_change", "widget"]
    change, table = said.statements
    assert change.view is not None and change.view.told
    assert table.widget is not None and len(table.widget.sets["select"]) == 11


def test_a_handle_named_twice_is_drawn_once_and_an_unknown_handle_draws_nothing(world):
    said = ask(world, [("count_sections", {"by": "owner"})], ["W1", "w1", "W9"])
    assert [s.kind for s in said.statements] == ["answer", "widget"]


def test_gaps_are_a_table_with_select_and_no_second_select_button(world):
    said = ask(
        world,
        [("find_sections", {"lacking": "owner"})],
        ["W1"],
        words="Which sections have no owner?",
        text="11 of the 20 sections have no known owner.",
    )
    assert [s.kind for s in said.statements] == ["answer", "widget"]
    widget = said.statements[1].widget
    assert widget is not None
    [table] = widget.blocks
    assert table.kind == "table" and len(table.rows) == 10 and table.total == 11
    assert [a.label for a in widget.actions] == ["Select 11"]
    assert len(widget.sets["select"]) == 11


def test_a_found_set_with_no_gap_keeps_its_select_button(world):
    said = ask(
        world,
        [("find_sections", {"state": "Oklahoma"})],
        ["W1"],
        words="Which sections are in Oklahoma?",
        text="6 of the 20 sections are in Oklahoma.",
    )
    assert [s.kind for s in said.statements] == ["answer", "view_change"]


# The foot (Figma `118:3`) ----------------------------------------------------------------


def test_the_foot_is_short_and_selects_the_largest_group(world):
    _, artifact = count(world, by="owner")
    spec = widget_of(artifact)
    assert spec["source"] == "From store · every section"
    rows = spec["blocks"][0]["rows"]
    largest = max((r for r in rows if r["label"] is not None), key=lambda r: r["value"])
    [action] = spec["actions"]
    assert action == {"id": "select", "label": f"Select {largest['value']:.0f}"}
    assert spec["sets"]["select"] == spec["sets"][largest["label"]]


def test_a_count_of_only_unknown_selects_the_unknown_group():
    section = network.Found("s1", [{"properties": {"section_id": "s1", "label": "A"}}])
    groups = counts.by_fact([section], "owner", {})
    spec = counts.count_by([section], groups, "owner", "sections", False, lambda: "W1").widget
    assert [a.label for a in spec.actions] == ["Select 1"]
    assert spec.sets["select"] == ["s1"]


def test_how_far_a_fact_is_known_selects_the_unknown_ones(world):
    _, artifact = count(world, by="known:diameter")
    spec = widget_of(artifact)
    unknown = spec["sets"]["Unknown"]
    assert spec["actions"] == [{"id": "select", "label": f"Select {len(unknown)}"}]
    assert spec["sets"]["select"] == unknown


def test_over_editions_the_foot_counts_the_editions_and_each_edition_selects(world):
    _, artifact = count(world, by="owner", over_editions=True, measure="km")
    spec = widget_of(artifact)
    points = spec["blocks"][0]["points"]
    assert spec["source"] == f"From store · {len(points)} editions · km as drawn"
    assert spec["actions"] == []
    every = {i for p in points for i in spec["sets"][p["at"]]}
    assert sum(len(spec["sets"][p["at"]]) for p in points) == len(every)


def test_bars_stand_upright_when_every_name_is_short_and_lie_down_when_one_is_long():
    def direction(*labels):
        sections = [
            network.Found(f"s{i}", [{"properties": {"section_id": f"s{i}", "label": "A"}}])
            for i, _ in enumerate(labels)
        ]
        groups = [counts.Group(label, [s]) for label, s in zip(labels, sections, strict=True)]
        [bars] = counts.count_by(
            sections, groups, "x", "sections", False, lambda: "W1"
        ).widget.blocks
        assert isinstance(bars, BarsBlock)
        return bars.direction

    assert direction("12 in", "16 in", None) == "up"
    assert direction("Example Pipe Line Co.", None) == "across"
    assert direction(*[f"{n} in" for n in range(8)]) == "across"


# What comes under a change the person told Studio to make ---------------------------------

OWNED = {"where": [{"attribute": "owner", "comparison": "is", "value": "Example Pipe Line Co."}]}


def on_the_way(then):
    """Two searches on the way, then the one the person's words told: its `then`."""
    return [
        [("count_sections", {"by": "name"})],
        [("find_sections", {"diameter": "20 in"})],
        [("find_sections", {**OWNED, "then": then})],
    ]


def test_told_to_filter_the_filter_is_the_whole_answer_with_no_widget_from_the_way(world):
    said = ask(world, on_the_way("filter"), [], words="Filter the table to Example Pipe Line Co.")
    [change] = said.statements
    assert change.kind == "view_change" and change.view is not None and change.view.told


def test_told_to_select_only_the_table_of_the_search_that_made_the_set_comes(world):
    said = ask(
        world, on_the_way("select"), [], words="Select the sections owned by Example Pipe Line Co."
    )
    assert [s.kind for s in said.statements] == ["view_change", "widget"]
    change, table = said.statements
    assert table.widget is not None and table.widget.title == "Owned by Example Pipe Line Co."
    assert change.view is not None and table.widget.sets["select"] == change.view.section_ids
