"""`show`: the model designs a widget, code fills every value from a set this question
found or read (plan 2026-12-15-001, U3). On the invented small world, and on an electric
twin of it whose sizes are voltages."""

import json

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.grounding import reads_from
from src.answer.prose import problems
from src.answer.schemas import Answer
from src.tools import TOOLS
from src.tools.handles import Handles
from src.tools.question import QuestionContext
from tests.support import _Bound, recording, studio_message


@pytest.fixture(scope="module")
def world():
    return load_world("small")


@pytest.fixture(scope="module")
def electric(world):
    """The small world as an electric network: every size a voltage in kV."""
    text = json.dumps(world)
    text = text.replace('"network": "gas"', '"network": "electric"')
    text = text.replace('"attribute_key": "diameter"', '"attribute_key": "voltage"')
    text = text.replace('"value_unit": "in"', '"value_unit": "kV"')
    return json.loads(text)


def tools(world, network="gas"):
    store = FakeStore(world)
    context = QuestionContext(store.client(), Handles(), network)
    return store, {t.name: _Bound(t, context) for t in TOOLS}


def shown(world, network="gas", before=(), **design):
    store, t = tools(world, network)
    for name, args in before:
        t[name].func(**args)
    said, artifact = t["show"].func(**design)
    widgets = list(artifact.get("widgets", {}).values())
    return said, (widgets[0] if widgets else None), artifact, store


def owners(world):
    """Each owner's sections counted here, as each row shows its owner now (its own, or its
    pipeline's): read the way a reader of the world would, apart from the tool."""
    from src.worked_out import context, network
    from src.worked_out.widget_build import values_of

    store = FakeStore(world).client()
    sections = network.sections_of(store.sections(network="gas", summary=True).rows)
    read = context.read_many(store, sorted({s.line_id for s in sections if s.line_id}))
    lines = {i: network.accepted_by_key(f) for i, f in read.items()}
    counted: dict[str | None, int] = {}
    for section in sections:
        for owner in values_of(section, "owner", lines) or [None]:
            counted[owner] = counted.get(owner, 0) + 1
    return counted


# Each kind of block ------------------------------------------------------------------


def test_bars_by_a_fact_count_every_group_and_unknown_last(world):
    said, widget, _, _ = shown(world, set_handle="network", show_as=["bars"], group_by="owner")

    [bars] = widget["blocks"]
    assert bars["kind"] == "bars" and bars["unit"] == "sections"
    assert {r["label"]: r["value"] for r in bars["rows"]} == owners(world)
    assert bars["rows"][-1]["label"] is None
    assert widget["title"] == "Sections by owner"
    assert widget["sets"]["Unknown"] and widget["meta"]["kind"] == "switch"
    assert said.startswith('{"worked_out": [{"handle": "W1", "text": "Drawn by code from')


# The foot (Figma `118:3`) ----------------------------------------------------------------


def test_the_foot_of_a_chart_selects_its_largest_known_group(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["bars"], group_by="owner")

    assert widget["source"] == "From store · every section"
    largest = max(owners(world).items(), key=lambda kv: (kv[0] is not None, kv[1]))
    assert widget["actions"] == [{"id": "select", "label": f"Select {largest[1]:.0f}"}]
    assert widget["sets"]["select"] == widget["sets"][largest[0]]


def test_the_foot_of_how_far_a_fact_is_known_selects_the_unknown_ones(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["donut"], group_by="known:diameter"
    )

    unknown = widget["sets"]["Unknown"]
    assert widget["actions"] == [{"id": "select", "label": f"Select {len(unknown)}"}]
    assert widget["sets"]["select"] == unknown


def test_under_an_area_the_foot_counts_the_editions_and_each_edition_selects(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["area"], group_by="owner", measure="km"
    )

    points = widget["blocks"][0]["points"]
    assert widget["source"] == f"From store · every section · {len(points)} editions · km as drawn"
    assert widget["actions"] == []
    every = {i for p in points for i in widget["sets"][p["at"]]}
    assert sum(len(widget["sets"][p["at"]]) for p in points) == len(every)


def test_a_section_area_does_not_establish_pipeline_coverage(world):
    _, tool = tools(world)
    _, sections = tool["find_sections"].func(state="Arkansas")
    _, drawing = tool["show"].func(set_handle="D1", show_as=["area"], group_by="owner")
    [widget] = drawing["widgets"].values()
    assert widget["blocks"][0]["kind"] == "area"

    _, pipeline_lookup = tool["find_lines"].func()
    _, section_context = tool["read_context"].func(world["codes"]["s15"])
    read = reads_from([sections, drawing, pipeline_lookup, section_context])
    read.words = "Draw an area graph of lines in Arkansas."
    chart = "The chart shows sections in Arkansas by owner."
    assert problems(chart, read) == []
    for claim in (
        "Arkansas has no pipelines drawn.",
        "There are no lines in Arkansas.",
        "The map does not show any pipelines in Arkansas.",
    ):
        assert any(
            p.startswith("statement 2:") and "describe what was drawn" in p
            for p in problems(f"{chart} {claim}", read, 2)
        )


def test_a_table_of_rows_selects_every_row_and_a_found_set_says_where_it_came_from(world):
    _, widget, _, _ = shown(
        world, before=[("find_sections", {"lacking": "owner"})], set_handle="D1", show_as=["table"]
    )

    assert widget["source"] == "From store"
    [action] = widget["actions"]
    assert action["label"] == f"Select {len(widget['sets']['select'])}"
    assert widget["meta"] == {"kind": "count", "text": f"{len(widget['sets']['select'])} sections"}


def test_a_pipeline_group_selects_its_sections_and_says_how_many(world):
    _, widget, _, _ = shown(
        world,
        before=[("find_lines", {})],
        set_handle="D1",
        show_as=["donut"],
        group_by="owner",
    )

    assert widget["actions"] == [{"id": "select", "label": "Select 3"}]


def test_a_listing_cut_off_says_there_may_be_more(world, monkeypatch):
    from src.clients import store_client

    listing = store_client.StoreClient.sections

    def cut(self, *args, **kwargs):
        whole = listing(self, *args, **kwargs)
        return store_client.Listing(whole.rows, cut=True, limit=whole.limit)

    monkeypatch.setattr(store_client.StoreClient, "sections", cut)
    _, t = tools(world)
    said, artifact = t["show"].func(set_handle="network", show_as=["bars"], group_by="owner")

    assert "there may be more" in said
    [widget] = artifact["widgets"].values()
    assert "cut off, there may be more" in widget["source"]


def test_top_keeps_the_largest_and_gathers_the_rest_as_others(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["bars"], group_by="owner", top=1)

    labels = [r["label"] for r in widget["blocks"][0]["rows"]]
    assert labels == ["Example Pipe Line Co.", "Others", None]
    counted = owners(world)
    others = sum(n for k, n in counted.items() if k not in ("Example Pipe Line Co.", None))
    assert widget["blocks"][0]["rows"][1]["value"] == others


def test_a_donut_of_how_far_a_fact_is_known(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["donut"], group_by="known:owner")

    [donut] = widget["blocks"]
    assert [(p["label"], p["state"]) for p in donut["parts"]] == [
        ("Cited", "cited"),
        ("Only proposed", "proposed"),
        ("Unknown", "unknown"),
    ]
    assert donut["total"] == "20 sections" and widget["title"] == "How far the owner is known"


@pytest.mark.parametrize("show_as", [["donut"], ["bars"]])
def test_how_far_a_fact_is_known_keeps_its_three_parts_whatever_top_is_given(world, show_as):
    # Cited, only proposed and Unknown are the whole of it: never folded into Others.
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=show_as, group_by="known:owner", top=1
    )

    [block] = widget["blocks"]
    labels = [p["label"] for p in block.get("parts", block.get("rows", []))]
    assert "Others" not in labels and "Cited" in labels


def test_an_area_over_editions_keeps_top_bands_then_others_and_unknown(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["area"], group_by="owner", top=2, measure="km"
    )

    [area] = widget["blocks"]
    assert [s["label"] for s in area["series"]] == [
        "Example Pipe Line Co.",
        "Others",
        "Unknown",
    ]
    assert area["unit"] == "km" and [p["at"] for p in area["points"]] == sorted(
        p["at"] for p in area["points"]
    )
    assert widget["source"].endswith("km as drawn")


def test_a_table_of_a_found_set_in_the_model_s_columns(world):
    _, widget, _, _ = shown(
        world,
        before=[("find_sections", {"lacking": "diameter"})],
        set_handle="D1",
        show_as=["table"],
        columns=["state", "owner", "length"],
        top=3,
    )

    [table] = widget["blocks"]
    assert table["columns"] == ["Section", "State", "Owner", "Length"]
    assert len(table["rows"]) == 3 and table["total"] == 18
    assert widget["title"] == "Sections with no known diameter"
    assert all(r[3].endswith(" km") for r in table["rows"])


def test_a_table_by_group_has_a_row_per_group_with_its_count_and_length(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["table"], group_by="state")

    [table] = widget["blocks"]
    assert table["columns"] == ["State", "Sections", "Km"]
    assert {r[0] for r in table["rows"]} >= {"Oklahoma", "Colorado"}
    assert widget["sets"]["Oklahoma"]


def test_two_blocks_draw_the_same_groups_twice(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["bars", "table"], group_by="owner"
    )

    assert [b["kind"] for b in widget["blocks"]] == ["bars", "table"]
    bars, table = widget["blocks"]
    assert [r["value"] for r in bars["rows"]] == [float(r[1]) for r in table["rows"]]


def test_the_facts_of_one_section_go_back_to_its_card(world):
    code = world["codes"]["s02"]
    said, widget, _, _ = shown(
        world, before=[("read_feature", {"feature_id": code})], set_handle="D1", show_as=["facts"]
    )
    assert widget is None and "`card` true" in said


def test_a_timeline_of_who_changed_a_fact_of_a_section_read(world):
    code = world["codes"]["s02"]
    _, widget, _, _ = shown(
        world,
        before=[("read_feature", {"feature_id": code})],
        set_handle="D1",
        show_as=["timeline"],
        group_by="owner",
    )

    assert widget["blocks"][0]["kind"] == "timeline"
    assert widget["blocks"][0]["entries"]


def test_bars_by_pipeline_name_each_pipeline_and_those_in_none(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["bars"], group_by="pipeline")

    labels = [r["label"] for r in widget["blocks"][0]["rows"]]
    assert "In no pipeline" in labels and "Example trunk line" in labels


# Pipelines are data too ----------------------------------------------------------------


def test_a_table_of_pipelines_with_their_owners_and_sections(world):
    _, widget, _, _ = shown(
        world,
        before=[("find_lines", {})],
        set_handle="D1",
        show_as=["table"],
        columns=["owner", "sections"],
    )

    [table] = widget["blocks"]
    assert table["columns"] == ["Pipeline", "Owner", "Sections"]
    assert ["Example trunk line", "Example Pipe Line Co.", "3"] in table["rows"]
    # A pipeline's row selects its sections.
    assert len(widget["sets"]["Example trunk line"]) == 3


def test_pipelines_counted_by_owner_say_pipelines(world):
    _, widget, _, _ = shown(
        world,
        before=[("find_lines", {})],
        set_handle="D1",
        show_as=["bars"],
        group_by="owner",
    )

    assert widget["blocks"][0]["unit"] == "pipelines" and widget["title"] == "Pipelines by owner"


def test_the_facts_of_one_pipeline(world):
    code = world["codes"]["l01"]
    _, widget, _, _ = shown(
        world, before=[("read_feature", {"feature_id": code})], set_handle="D1", show_as=["facts"]
    )

    rows = {r["label"]: r["value"] for r in widget["blocks"][0]["rows"]}
    assert set(rows) == {"Name", "Owner", "Operator"} and rows["Owner"] == "Example Pipe Line Co."


# Another network -----------------------------------------------------------------------


def test_on_electric_voltage_groups_and_no_gas_word_is_offered(electric):
    _, widget, _, _ = shown(
        electric, network="electric", set_handle="network", show_as=["bars"], group_by="voltage"
    )

    labels = [r["label"] for r in widget["blocks"][0]["rows"]]
    assert "20 kV" in labels and widget["title"] == "Sections by voltage"
    said, none, _, _ = shown(
        electric, network="electric", set_handle="network", show_as=["bars"], group_by="diameter"
    )
    assert none is None and "voltage" in said and "diameter" not in said


# What a set cannot fill goes back -------------------------------------------------------


@pytest.mark.parametrize(
    ("design", "why"),
    [
        ({"set_handle": "D7", "show_as": ["bars"]}, "D7 is not a set this question read"),
        ({"set_handle": "network", "show_as": ["bars"]}, "bars needs group_by"),
        (
            {"set_handle": "network", "show_as": ["bars"], "group_by": "colour"},
            "group_by is one of",
        ),
        (
            {"set_handle": "network", "show_as": ["donut"], "group_by": "state"},
            "A donut has 1 to 4 parts; state makes",
        ),
        (
            {"set_handle": "network", "show_as": ["area"], "group_by": "state"},
            "area draws sections",
        ),
        ({"set_handle": "network", "show_as": ["facts"]}, "facts is for one thing"),
        (
            {
                "set_handle": "network",
                "show_as": ["table"],
                "columns": ["owner", "state", "length", "operator"],
            },
            "A table has at most 4 columns",
        ),
        ({"set_handle": "network", "show_as": ["table"], "columns": ["colour"]}, "columns are of"),
        (
            {
                "set_handle": "network",
                "show_as": ["table"],
                "group_by": "pipeline",
                "columns": ["owner", "sections"],
            },
            "A table grouped by pipeline has a row per group and its count: no columns",
        ),
        ({"set_handle": "network", "show_as": ["bars"], "group_by": "owner", "top": 0}, "top is 1"),
        (
            {"set_handle": "network", "show_as": ["bars", "table", "donut"], "group_by": "owner"},
            "one or two",
        ),
    ],
)
def test_a_design_the_set_cannot_fill_goes_back_and_nothing_is_drawn(world, design, why):
    said, widget, artifact, _ = shown(world, **design)

    assert why in said and widget is None and artifact == {}


def test_a_timeline_of_a_set_not_read_whole_or_of_pipelines_goes_back(world):
    l01 = world["codes"]["l01"]
    said, _, _, _ = shown(
        world, before=[("read_feature", {"feature_id": l01})], set_handle="D1", show_as=["timeline"]
    )
    assert "timeline is for one section read" in said


def test_pipelines_have_no_length_of_their_own(world):
    said, _, _, _ = shown(
        world,
        before=[("find_lines", {})],
        set_handle="D1",
        show_as=["bars"],
        group_by="owner",
        measure="km",
    )
    assert "no length of its own" in said


def test_drawing_a_set_twice_reads_the_section_list_once(world):
    store, t = tools(world)
    t["find_sections"].func(lacking="owner")

    t["show"].func(set_handle="D1", show_as=["table"])
    t["show"].func(set_handle="D1", show_as=["bars"], group_by="state")

    assert len([r for r in store.requests if "include=summary" in r]) == 1


# Through the answer --------------------------------------------------------------------


def ask(world, model, words):
    store = FakeStore(world)
    graph = build_graph(store=store.client(), model=model)
    out = graph.invoke({"messages": [studio_message(words, {"words": words}, id="q1")]})
    return Answer.model_validate(out["answer"])


def draft(text):
    ref = {"key": "w1", "type": "worked_out", "id": "W1"}
    return {"statements": [{"kind": "worked_out", "text": text, "refs": [ref]}]}


def test_the_widget_is_drawn_under_the_answer_with_the_model_s_title(world):
    design = {
        "set_handle": "network",
        "show_as": ["bars"],
        "group_by": "owner",
        "title": "Who owns what",
    }
    model = recording([("show", design)], draft(""))

    answer = ask(world, model, "chart the owners")

    widget = next(s.widget for s in answer.statements if s.kind == "widget")
    assert widget.title == "Who owns what"


def test_a_title_that_says_what_was_not_read_is_replaced_by_code_s(world):
    design = {
        "set_handle": "network",
        "show_as": ["bars"],
        "group_by": "owner",
        "title": "The 7 owners since 1911",
    }
    model = recording([("show", design)], draft(""))

    answer = ask(world, model, "chart the owners")

    widget = next(s.widget for s in answer.statements if s.kind == "widget")
    assert widget.title == "Sections by owner"


@pytest.mark.parametrize(
    "draw", [{"group_by": "line"}, {"show_as": ["table"], "columns": ["line"]}]
)
def test_a_set_is_drawn_by_the_line_its_sections_are_in(world, draw):
    asked = {"set_handle": "network", "show_as": ["bars"], **draw}
    named = {k: ["pipeline"] if k == "columns" else "pipeline" for k in draw if k != "show_as"}

    _, by_line, _, _ = shown(world, **asked)
    _, by_key, _, _ = shown(world, **{**asked, **named})

    assert by_line == by_key


def test_an_order_or_a_kind_it_does_not_have_goes_back_to_the_model(world):
    bad = {"set_handle": "network", "show_as": ["pie"], "sort": "age"}
    model = recording([("show", bad)], {"statements": []})

    ask(world, model, "chart the owners")

    assert "Input should be 'bars'" in model.sent[1]
    assert "Input should be 'size' or 'name'" in model.sent[1]


def test_a_found_set_drawn_again_is_drawn_once_as_the_model_designed_it(world):
    steps = [
        ("find_sections", {"lacking": "diameter"}),
        ("show", {"set_handle": "D1", "show_as": ["bars"], "group_by": "state"}),
    ]
    model = recording(*[[s] for s in steps], draft(""))

    answer = ask(world, model, "chart the sections with no diameter by state")

    widgets = [s.widget for s in answer.statements if s.widget is not None]
    assert [w.title for w in widgets] == ["Sections by state"]


# The rest of the ways a design is filled ----------------------------------------------


def test_bars_by_edition_stand_upright_oldest_first(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["bars"], group_by="edition")

    [bars] = widget["blocks"]
    years = [r["label"] for r in bars["rows"] if r["label"] is not None]
    assert bars["direction"] == "up" and years == sorted(years)
    assert "first shown in" in widget["source"]


def test_sorted_by_name_the_groups_run_a_to_z_with_unknown_last(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["bars"], group_by="owner", sort="name"
    )

    labels = [r["label"] for r in widget["blocks"][0]["rows"]]
    assert labels[:-1] == sorted(labels[:-1]) and labels[-1] is None


def test_a_donut_of_sections_all_the_same_is_one_part(world):
    features = {
        i: {**f, "claims": [c for c in f["claims"] if c["attribute_key"] != "name"]}
        for i, f in world["features"].items()
    }
    _, widget, _, _ = shown(
        {**world, "features": features},
        set_handle="network",
        show_as=["donut"],
        group_by="known:name",
    )

    [donut] = widget["blocks"]
    assert donut["parts"] == [{"label": "Unknown", "value": 20, "state": "unknown"}]
    assert donut["total"] == "20 sections"


def test_a_donut_of_values_marks_only_unknown_as_unknown(world):
    _, widget, _, _ = shown(world, set_handle="network", show_as=["donut"], group_by="owner", top=2)

    states = {p["label"]: p["state"] for p in widget["blocks"][0]["parts"]}
    assert states.pop("Unknown") == "unknown" and set(states.values()) == {"other"}


def test_an_area_whose_values_all_fit_has_no_others(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["area"], group_by="diameter", top=2
    )

    labels = [s["label"] for s in widget["blocks"][0]["series"]]
    assert sorted(labels[:2]) == ["16 in", "20 in"] and labels[2] == "Unknown"


def test_a_table_can_name_each_section_s_pipeline(world):
    _, widget, _, _ = shown(
        world, set_handle="network", show_as=["table"], columns=["pipeline"], top=20
    )

    cells = {r[1] for r in widget["blocks"][0]["rows"]}
    assert cells == {"Example trunk line", None}


def test_an_empty_set_has_nothing_to_draw(world):
    said, widget, _, _ = shown(
        world,
        before=[("find_sections", {"longer_than_km": 100000})],
        set_handle="D1",
        show_as=["table"],
    )
    assert widget is None and "There is nothing to draw" in said


@pytest.mark.parametrize(
    ("group_by", "why"),
    [(None, "timeline needs group_by"), ("operator", "Nobody has set the operator")],
)
def test_a_timeline_needs_a_fact_someone_changed(world, group_by, why):
    code = world["codes"]["s02"]
    said, widget, _, _ = shown(
        world,
        before=[("read_feature", {"feature_id": code})],
        set_handle="D1",
        show_as=["timeline"],
        group_by=group_by,
    )
    assert widget is None and why in said


def test_a_listing_without_values_draws_nothing(world):
    said, widget, _, _ = shown(
        {**world, "no_summary": True}, set_handle="network", show_as=["bars"], group_by="owner"
    )
    assert widget is None and said


# The shape Studio reads -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("show_as", "group_by", "tool"),
    [
        (["bars"], "owner", "count"),
        (["donut"], "known:owner", "count"),
        (["area"], "owner", "count"),
        (["table"], None, "store"),
        (["table", "bars"], "owner", "store"),
    ],
)
def test_the_tile_s_tool_is_a_key_studio_knows_never_show(world, show_as, group_by, tool):
    _, widget, _, _ = shown(world, set_handle="network", show_as=show_as, group_by=group_by)
    assert widget["tool"] == tool


def test_facts_read_store_and_a_timeline_is_a_history(world):
    code, line = world["codes"]["s02"], world["codes"]["l01"]
    read = [("read_feature", {"feature_id": code})]
    whole = [("read_feature", {"feature_id": line})]
    _, facts, _, _ = shown(world, before=whole, set_handle="D1", show_as=["facts"])
    _, history, _, _ = shown(
        world, before=read, set_handle="D1", show_as=["timeline"], group_by="owner"
    )
    assert (facts["tool"], history["tool"]) == ("store", "history")


def test_charts_say_what_their_groups_parts_and_points_are(world):
    _, bars, _, _ = shown(world, set_handle="network", show_as=["bars"], group_by="owner")
    _, donut, _, _ = shown(world, set_handle="network", show_as=["donut"], group_by="known:owner")
    _, km, _, _ = shown(
        world, set_handle="network", show_as=["donut"], group_by="owner", measure="km", top=2
    )
    _, area, _, _ = shown(world, set_handle="network", show_as=["area"], group_by="owner")
    _, lines, _, _ = shown(
        world,
        before=[("find_lines", {})],
        set_handle="D1",
        show_as=["donut"],
        group_by="owner",
    )

    assert bars["blocks"][0]["group"] == "owner"
    assert donut["blocks"][0]["group"] == "how far the owner is known"
    assert donut["blocks"][0]["unit"] == "sections" and km["blocks"][0]["unit"] == "km"
    assert km["blocks"][0]["total"].endswith(" km")
    assert lines["blocks"][0]["unit"] == "pipelines"
    assert area["blocks"][0]["point"] == "edition"


def test_two_blocks_of_one_kind_go_back(world):
    said, widget, _, _ = shown(
        world, set_handle="network", show_as=["donut", "donut"], group_by="owner"
    )
    assert widget is None and "two different kinds" in said


def test_a_value_that_reads_as_code_s_own_group_is_quoted_and_kept_apart(world):
    # An owner literally called "Unknown", and one called "Others": invented, to collide.
    text = json.dumps(world)
    text = text.replace("Sample Gas Co.", "Unknown").replace("Invented Natural Gas Corp.", "Others")
    clashing = json.loads(text)

    _, widget, _, _ = shown(
        clashing, set_handle="network", show_as=["bars"], group_by="owner", top=1
    )

    labels = [r["label"] for r in widget["blocks"][0]["rows"]]
    assert labels == ["Example Pipe Line Co.", "Others", None]
    _, every, _, _ = shown(clashing, set_handle="network", show_as=["bars"], group_by="owner")
    keys = set(every["sets"])
    assert {'"Unknown"', '"Others"', "Unknown"} <= keys
    assert every["sets"]["Unknown"] != every["sets"]['"Unknown"']


def test_a_timeline_of_a_fact_only_proposed_says_one_waits_for_review(world):
    code = world["codes"]["s03"]  # only a proposal from a tool, for owner
    said, widget, _, _ = shown(
        world,
        before=[("read_feature", {"feature_id": code})],
        set_handle="D1",
        show_as=["timeline"],
        group_by="owner",
    )
    assert widget is None and "one value waits for review in Details" in said


# Drawn once -----------------------------------------------------------------------------


def test_the_same_widget_asked_for_again_is_not_drawn_again(world):
    _, t = tools(world)
    design = {"set_handle": "network", "show_as": ["table"], "group_by": "state", "measure": "km"}
    _, first = t["show"].func(**design, title="Pipe by state")
    said, again = t["show"].func(**design, title="Kilometres of pipe in each state")

    [(handle, widget)] = first["widgets"].items()
    assert f"already drawn as {handle}" in said
    assert "worked_out" not in again
    [(same, retitled)] = again["widgets"].items()
    assert same == handle and retitled["id"] == widget["id"]
    assert retitled["title"] == "Kilometres of pipe in each state"


def test_the_same_widget_asked_again_without_a_title_keeps_the_title_it_had(world):
    _, t = tools(world)
    design = {"set_handle": "network", "show_as": ["table"], "group_by": "state"}
    t["show"].func(**design, title="Pipe by state")
    said, again = t["show"].func(**design)

    assert "already drawn as" in said and again == {"repeat": True}


def test_a_table_asked_again_in_its_own_default_columns_is_not_drawn_again(world):
    _, t = tools(world)
    t["find_sections"].func(lacking="owner")
    _, first = t["show"].func(set_handle="D1", show_as=["table"])
    [(handle, widget)] = first["widgets"].items()
    columns = [
        c.lower().replace("first shown", "edition") for c in widget["blocks"][0]["columns"][1:]
    ]
    said, again = t["show"].func(
        set_handle="D1", show_as=["table"], columns=columns, title="Unowned"
    )

    assert f"already drawn as {handle}" in said
    assert list(again["widgets"]) == [handle] and "worked_out" not in again


def test_a_different_widget_of_the_same_set_is_still_drawn(world):
    _, t = tools(world)
    t["show"].func(set_handle="network", show_as=["table"], group_by="state")
    _, second = t["show"].func(set_handle="network", show_as=["bars"], group_by="state")

    assert len(second["widgets"]) == 1
