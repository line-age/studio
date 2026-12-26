"""Reading store (Figma `122:140`, board 3): a section's card, each fact as its row shows
it with its sources, drawn when the person asks about the section as a whole; and the
sections a fact's value finds ("owned by X") as a table with Select and Show all. Code
builds both; the model never writes a value or a number of them. On the invented world."""

import json

import pytest

from evals.world import FakeStore, load_world
from src.answer.render import feature_name, short_id
from src.answer.widgets import CountMeta, TableBlock
from src.tools.network import WhereArg
from src.worked_out import counts, facts, network
from tests.support import bound_tools
from tests.unit.test_cite import Chat
from tests.unit.test_next_steps import press


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def card_of(world, code):
    """The card read_context builds for one section, by its code in the world."""
    tools = {t.name: t for t in bound_tools(FakeStore(world).client())}
    section = world["codes"][code]
    _, artifact = tools["read_context"].func(section_id=section)
    return artifact["cards"][section]


def rows_of(card):
    [block] = card["widget"]["blocks"]
    return {r["label"]: (r["value"], r.get("note")) for r in block["rows"]}


def answer(section_id, text="Here is what is known about it.", card=False):
    return {
        "statements": [
            {
                "kind": "answer",
                "text": text,
                "card": card,
                "refs": [{"key": "f1", "type": "feature", "id": section_id}],
            }
        ]
    }


# The card -------------------------------------------------------------------------------


def test_the_card_shows_each_fact_as_the_row_does_with_its_sources(world):
    card = card_of(world, "s02")
    widget = card["widget"]
    assert widget["tool"] == "store" and widget["title"] == "Sampletown lateral"
    # A named section has its code beside its name.
    assert widget["meta"] == {"kind": "count", "text": short_id(world["codes"]["s02"])}
    assert list(rows_of(card)) == [
        "Pipeline",
        "Owner",
        "Operator",
        "Diameter",
        "First seen",
        "Last seen",
        "Built",
        "Length",
    ]
    rows = rows_of(card)
    assert rows["Pipeline"] == ("In no pipeline", None)
    assert rows["Owner"] == ("Example Pipe Line Co.", "1 source")
    assert rows["Diameter"] == ("20 in", "1 source")
    assert rows["First seen"] == ("1932 edition", "1 map")
    assert rows["Length"][1] == "worked out" and rows["Length"][0].endswith(" km")
    assert rows["Operator"] == (None, None)
    assert widget["blocks"][0]["summary"] == {"cited": 3, "proposed": 0, "unknown": 3}
    assert widget["source"] == "From store · 3 claims, 2 sources"


def test_unknown_is_never_filled_and_a_section_with_no_name_is_called_by_its_code(world):
    card = card_of(world, "s01")
    rows = rows_of(card)
    assert rows["Owner"] == (None, None) and rows["Built"] == (None, None)
    assert card["widget"]["meta"] is None
    assert card["widget"]["title"] == feature_name({"id": world["codes"]["s01"], "kind": "section"})
    assert card["unknown"] == ["owner", "operator", "diameter", "status"]


def test_a_proposal_waiting_is_counted_as_proposed_and_never_shown_as_the_value(world):
    card = card_of(world, "s03")
    assert rows_of(card)["Owner"] == (None, "1 proposed")
    assert card["widget"]["blocks"][0]["summary"] == {"cited": 1, "proposed": 1, "unknown": 4}


def test_an_electricity_card_shows_its_own_facts_never_diameter(world):
    text = json.dumps(world)
    for old, new in (
        ('"network": "gas"', '"network": "electric"'),
        ('"attribute_key": "diameter"', '"attribute_key": "voltage"'),
        ('"value_unit": "in"', '"value_unit": "kV"'),
    ):
        text = text.replace(old, new)
    card = card_of(json.loads(text), "s02")
    rows = rows_of(card)
    assert rows["Voltage"] == ("20 kV", "1 source")
    assert "Diameter" not in rows
    assert list(rows)[1:4] == ["Owner", "Operator", "Voltage"]


def test_an_owner_read_from_the_pipeline_says_so(world):
    rows = rows_of(card_of(world, "s06"))
    assert rows["Pipeline"] == ("Example trunk line", None)
    assert rows["Owner"] == ("Example Pipe Line Co.", "on the pipeline")


def test_sizes_that_disagree_show_the_latest_and_say_they_disagree(world):
    assert rows_of(card_of(world, "s07"))["Diameter"] == ("16 in", "sources disagree")


def test_last_seen_needs_a_map_confirmed_to_no_longer_show_it(world):
    assert rows_of(card_of(world, "s09"))["Last seen"] == ("1926 edition, not on 1951", "2 maps")
    # Proposed and not decided: Unknown, with the proposal counted.
    assert rows_of(card_of(world, "s08"))["Last seen"] == (None, "1 proposed")


def test_built_is_read_from_the_status_as_studios_build_date_row(world):
    assert rows_of(card_of(world, "s11"))["Built"] == ("In service by 1933", "1 source")


@pytest.mark.parametrize(
    ("claims", "words"),
    [
        ([("under_construction", "1939"), ("operational", "1940/..")], "1939 to 1940"),
        ([("operational", "1940/.."), ("operational", "1937/..")], "In service by 1937"),
        ([("under_construction", "1939")], "Under construction in 1939"),
        ([("operational", "../1950")], "In service by 1950"),
        ([("operational", "about then")], "In service, about then"),
        ([("operational", None)], None),
        ([("decommissioned", "1950")], None),
    ],
)
def test_build_date_reads_as_facts_ts_does(claims, words):
    said = facts.build_date([facts.Stated(value, valid) for value, valid in claims])
    assert (said[0] if said else None) == words


def test_a_status_cited_only_to_a_map_is_no_build_date():
    assert facts.build_date([facts.Stated("operational", "1940", map_only=True)]) is None


# When the card is drawn ---------------------------------------------------------------


def test_asked_about_as_a_whole_the_answer_comes_with_the_card_and_its_search(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, answer(s01, card=True))
    out = chat.ask("What do we know about this section?", [s01], press=False)
    kinds = [s["kind"] for s in out["answer"]["statements"]]
    assert kinds == ["answer", "widget"]
    widget = out["answer"]["statements"][1]["widget"]
    assert [a["label"] for a in widget["actions"]] == ["Show on map", "Search for Owner"]
    assert widget["sets"] == {"map": [s01], "search": [s01]}
    search = widget["actions"][1]
    # A next step kept by id, like an Unknown line's: only what was offered can run.
    assert out["cite"]["ways"][search["offer"]] == {
        "kind": "search",
        "section_id": s01,
        "attribute": "owner",
        "pipeline_id": None,
    }


def test_search_for_a_fact_brings_the_search_card_and_spends_nothing(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, answer(s01, card=True))
    out = chat.ask("What do we know about this section?", [s01], press=False)
    search = out["answer"]["statements"][1]["widget"]["actions"][1]
    [card] = press(chat, {"id": search["offer"], "label": search["label"]})
    assert card["kind"] == "search_offer" and card["search"]["section_id"] == s01
    assert chat.cite.inputs == []


def test_a_card_with_nothing_cite_looks_for_unknown_offers_no_search(world):
    s07 = world["codes"]["s07"]  # owner and diameter known; when it was built is not
    chat = Chat(world, answer(s07, card=True))
    out = chat.ask("Tell me about this section", [s07], press=False)
    widget = out["answer"]["statements"][1]["widget"]
    assert [a["label"] for a in widget["actions"]] == ["Show on map", "Search for Built"]


def test_asked_about_a_section_beside_the_attached_one_only_that_one_has_a_card(world):
    s14, s15 = world["codes"]["s14"], world["codes"]["s15"]
    chat = Chat(
        world,
        [("find_nearby", {"section_id": s14})],
        [("read_context", {"section_id": s15})],
        answer(s15, "It is owned by Invented Natural Gas Corp.", card=True),
    )
    out = chat.ask("Tell me about the nearest section to this one", [s14], press=False)
    cards = [s["widget"]["title"] for s in out["answer"]["statements"] if s["kind"] == "widget"]
    assert cards == [feature_name(world["features"][s15])]


def test_a_question_about_one_fact_has_no_card(world):
    s02 = world["codes"]["s02"]
    chat = Chat(world, answer(s02, "It is owned by Example Pipe Line Co."))
    out = chat.ask("Who owned it?", [s02], press=False)
    assert [s["kind"] for s in out["answer"]["statements"]] == ["answer"]


# The table of sections found by a fact's value ------------------------------------------


def find(world, **args):
    tools = {t.name: t for t in bound_tools(FakeStore(world).client())}
    return tools["find_sections"].func(**args)


def test_sections_owned_by_a_company_are_a_table_with_select(world):
    where = [WhereArg(attribute="owner", comparison="is", value="Example Pipe Line Co.")]
    _, artifact = find(world, where=where)
    [spec] = artifact["widgets"].values()
    assert spec["title"] == "Owned by Example Pipe Line Co."
    [table] = spec["blocks"]
    assert table["columns"] == ["Section", "Owner", "Length"]
    assert {row[1] for row in table["rows"]} == {"Example Pipe Line Co."}
    ids = artifact["found"]["ids"]
    assert len(table["rows"]) == len(ids) <= counts.FOUND_ROWS
    assert all(row[2].endswith(" km") for row in table["rows"])
    assert spec["meta"]["text"] == f"{len(ids)} sections"
    assert [a["label"] for a in spec["actions"]] == [f"Select {len(ids)}"]
    assert spec["sets"] == {"select": ids}
    assert spec["source"] == "From store · owner its own or its pipeline's"


def test_more_than_eight_found_shows_eight_and_offers_show_all(world):
    store = FakeStore(world).client()
    found = network.sections_of(store.sections(network="gas", summary=True).rows)
    assert len(found) > counts.FOUND_ROWS
    spec = counts.sections_table(found, "whose operator is known", [], cut=False)
    ids = [s.id for s in found]
    [table] = spec.blocks
    assert isinstance(table, TableBlock) and len(table.rows) == counts.FOUND_ROWS
    assert isinstance(spec.meta, CountMeta)
    assert spec.meta.text == f"{counts.FOUND_ROWS} of {len(ids)}"
    assert [a.label for a in spec.actions] == [f"Select {len(ids)}", f"Show all {len(ids)}"]
    assert spec.sets == {"select": ids, "all": ids}
    assert spec.title == "Sections whose operator is known"
    assert spec.source == "From store · as each row shows it"


def test_a_list_cut_off_says_there_may_be_more(world):
    store = FakeStore(world).client()
    found = network.sections_of(store.sections(network="gas").rows)[:2]
    spec = counts.sections_table(found, "with a known owner", [("owner", "known", None)], True)
    assert spec.source == "From store · cut off, there may be more"


def test_a_size_found_is_a_table_too_with_the_size_each_row_shows(world):
    _, artifact = find(
        world, where=[WhereArg(attribute="diameter", comparison="is", value="20 in")]
    )
    [spec] = artifact["widgets"].values()
    assert all(row[1] == "20 in" for row in spec["blocks"][0]["rows"])
    assert spec["title"].startswith("Sections ")


def test_nothing_found_draws_no_table(world):
    where = [WhereArg(attribute="owner", comparison="is", value="Nobody Gas Co.")]
    _, artifact = find(world, where=where)
    assert "widgets" not in artifact


def test_a_count_of_a_found_set_by_place_or_year_keeps_its_select_button(world):
    _, artifact = find(world, first_shown=1932, count_only=True)
    assert "widgets" not in artifact


def test_a_feature_read_twice_is_marked_as_a_repeat_and_read_once():
    from evals.world import FakeStore, load_world
    from tests.support import bound_tools

    world = load_world("small")
    store = FakeStore(world)
    read_feature = bound_tools(store.client())[0]
    read_feature.func(world["codes"]["s01"])
    asked = len(store.requests)
    said, artifact = read_feature.func(world["codes"]["s01"])

    assert said.startswith("You already read") and artifact == {"repeat": True}
    assert len(store.requests) == asked


# A pipeline or several sections as a whole -----------------------------------------------


@pytest.mark.parametrize(
    ("codes", "title"),
    [
        (["l01"], "The sections of Example trunk line"),
        (["s02", "s06", "s07"], "These sections"),
    ],
)
def test_a_whole_of_several_sections_comes_with_one_table_of_them(world, codes, title):
    ids = [world["codes"][c] for c in codes]
    chat = Chat(world, answer(ids[0], "It is owned by Example Pipe Line Co.", card=True))
    kinds = {"l": "pipeline", "s": "section"}
    about = [{"kind": kinds[c[0]], "id": i} for c, i in zip(codes, ids, strict=True)]
    out = chat.ask("Tell me about these", about, press=False)
    [widget] = [s["widget"] for s in out["answer"]["statements"] if s["kind"] == "widget"]
    [table] = widget["blocks"]
    assert table["columns"] == ["Section", "Owner", "First shown", "Length"]
    assert widget["title"] == title
    assert len(table["rows"]) == 3 and widget["actions"][0]["label"] == "Select 3"


def test_several_sections_asked_one_thing_have_no_table(world):
    ids = [world["codes"][c] for c in ("s02", "s06")]
    chat = Chat(world, answer(ids[0], "Both are owned by Example Pipe Line Co."))
    out = chat.ask("Who owns these?", ids, press=False)
    assert "widget" not in [s["kind"] for s in out["answer"]["statements"]]
