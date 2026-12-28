"""A next step (Figma section 34, src/flows/next_steps.py): an answer that leaves a fact
Unknown, or names a pipeline a section may belong to, ends with buttons. A press spends
and writes nothing; search and add bring the card that acts. On the invented world."""

import pytest

from evals.world import load_world
from src.agent.reply import CARD_GONE
from src.answer.render import FIXED_LINES, feature_name, short_id
from src.answer.schemas import Answer, Ref, Statement, StatementKind
from src.flows.cite_flow import CITE_LINES
from src.flows.next_steps import add_ways
from tests.unit.test_cite import Chat
from tests.unit.test_leads import context_of, lead
from tests.unit.test_one_network import drawn_in


@pytest.fixture
def world():
    return load_world("small")


def unknown(section_id, attribute):
    return {
        "statements": [
            {
                "kind": "unknown",
                "text": "No source says.",
                "refs": [{"key": "f1", "type": "feature", "id": section_id}],
                "attribute": attribute,
            }
        ]
    }


def press(chat, way):
    out = chat.ask(way["label"], action={"kind": "way", "offer": way["id"]}, press=False)
    return out["answer"]["statements"]


def test_an_unknown_owner_ends_with_a_search_and_its_press_brings_the_card(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "owner"))
    out = chat.ask("Who owned it?", [s01], press=False)
    [line] = out["answer"]["statements"]
    [way] = line["way"]
    assert (way["kind"], way["label"]) == ("search", "Search our sources for the owner")

    [card] = press(chat, way)
    assert card["kind"] == "search_offer" and card["search"]["ready"]
    assert card["search"]["section_id"] == s01 and card["search"]["from_line"]
    assert card["search"]["places"] and card["search"]["line_type"] == "natural gas"
    assert chat.cite.inputs == []  # a card, not a search: nothing spent


def test_with_no_town_along_the_line_the_card_waits_for_one(world, monkeypatch):
    monkeypatch.setattr("src.agent.nodes.actions.towns_along", lambda _: [])
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "owner"))
    [way] = chat.ask("Who owned it?", [s01], press=False)["answer"]["statements"][0]["way"]
    [card] = press(chat, way)
    assert card["kind"] == "search_offer" and not card["search"]["ready"]
    assert chat.cite.inputs == []


def test_an_unknown_operator_offers_the_search(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "operator"))
    out = chat.ask("Who operated it?", [s01], press=False)
    [way] = out["answer"]["statements"][0]["way"]
    assert (way["kind"], way["label"]) == ("search", "Search our sources for the operator")


def test_a_fact_cite_does_not_look_for_is_set_by_hand_and_not_kept(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "commodity"))
    out = chat.ask("What did it carry?", [s01], press=False)
    [way] = out["answer"]["statements"][0]["way"]
    assert (way["kind"], way["label"]) == ("set", "Set the commodity")
    # Studio's own: the Agent keeps nothing to answer it with.
    assert way["id"] not in (out.get("cite") or {}).get("ways", {})


def test_in_a_network_cite_does_not_search_an_unknown_is_set_by_hand(world):
    s01 = drawn_in(world, "electric")
    chat = Chat(world, unknown(s01, "owner"), network="electric")
    out = chat.ask("Who owned it?", [s01], press=False)
    [way] = out["answer"]["statements"][0]["way"]
    assert way["kind"] == "set"


def test_a_pipeline_lead_ends_with_add_and_show_and_add_brings_the_change_card(world):
    s15, s16, l01 = (world["codes"][c] for c in ("s15", "s16", "l01"))
    handle = lead(context_of(world, "s15"), "pipeline_candidate")["handle"]
    draft = {
        "statements": [
            {"kind": "lead", "text": "", "refs": [{"key": "l", "type": "lead", "id": handle}]}
        ]
    }
    chat = Chat(world, [("read_context", {"section_id": s15})], draft)
    out = chat.ask("Which pipeline is this?", [s15], press=False)
    [line] = out["answer"]["statements"]
    add, show = line["way"]
    assert (add["kind"], add["pipeline_id"], add["section_id"]) == ("add", l01, s15)
    assert (show["kind"], show["section_id"]) == ("show", s16)

    [card] = press(chat, add)
    assert card["kind"] == "change_offer"
    assert card["change"]["kind"] == "add" and card["change"]["pipeline_id"] == l01
    assert card["change"]["section_ids"] == [s15]
    assert chat.writer.bundles == []  # Studio makes it, on Approve


def test_a_press_on_a_way_the_thread_never_offered_does_nothing(world):
    chat = Chat(world)
    [line] = press(chat, {"id": "not-offered", "label": "Search"})
    assert line["text"] == CARD_GONE


def test_a_search_press_in_a_network_cite_no_longer_searches_says_so(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "owner"))
    [way] = chat.ask("Who owned it?", [s01], press=False)["answer"]["statements"][0]["way"]
    drawn_in(chat.world, "electric")
    [line] = press(chat, way)
    assert line["text"] == CITE_LINES["network_not_searched"]


def searching_off(chat):
    # As a service started with no search configured (test_cite_freeze does the same).
    for node in chat.graph.nodes.values():
        deps = getattr(getattr(node.bound, "func", None), "args", [None])[0]
        if deps is not None and hasattr(deps, "cite"):
            deps.cite = None


def test_with_search_off_a_search_press_says_so(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "owner"))
    [way] = chat.ask("Who owned it?", [s01], press=False)["answer"]["statements"][0]["way"]
    searching_off(chat)
    [line] = press(chat, way)
    assert line["text"] == CITE_LINES["search_off"]


def test_store_unreachable_at_the_press_is_said(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, unknown(s01, "owner"))
    [way] = chat.ask("Who owned it?", [s01], press=False)["answer"]["statements"][0]["way"]
    chat.store.fail = "unreachable"
    [line] = press(chat, way)
    assert (line["kind"], line["text"]) == ("failure", FIXED_LINES["store_unreachable"])


def test_a_section_placed_since_the_lead_moves_and_the_card_says_from_where(world):
    s15, l01, l02 = (world["codes"][c] for c in ("s15", "l01", "l02"))
    handle = lead(context_of(world, "s15"), "pipeline_candidate")["handle"]
    draft = {
        "statements": [
            {"kind": "lead", "text": "", "refs": [{"key": "l", "type": "lead", "id": handle}]}
        ]
    }
    chat = Chat(world, [("read_context", {"section_id": s15})], draft)
    add, _ = chat.ask("Which pipeline is this?", [s15], press=False)["answer"]["statements"][0][
        "way"
    ]
    placed = {**world["links"][0], "id": "placed-since", "from_feature_id": s15}
    placed["to_feature_id"] = l02
    world["links"].append(placed)
    world["features"][s15]["links"].append(placed)
    [card] = press(chat, add)
    assert card["change"]["pipeline_id"] == l01
    assert feature_name(world["features"][l02]) in card["change"]["note"]


# Which lines get a next step, read straight from what was read for s15 (in no pipeline;
# s16, drawn touching it, is in l01).


def ways(world, *statements):
    read = context_of(world, "s15")
    read.asked_about = [world["codes"]["s15"]]
    answer, kept = add_ways(Answer(statements=list(statements)), read, can_search=True)
    return [[(w.kind, w.section_id) for w in st.way] for st in answer.statements], kept


def feature(world, code):
    return Ref(type="feature", id=world["codes"][code])


def test_an_unknown_about_a_pipeline_or_two_sections_gets_no_way(world):
    on_pipeline = Statement(
        kind="unknown", text="x", attribute="owner", refs=[feature(world, "l01")]
    )
    on_two = Statement(
        kind="unknown",
        text="x",
        attribute="owner",
        refs=[feature(world, "s15"), feature(world, "s16")],
    )
    assert ways(world, on_pipeline, on_two) == ([[], []], {})


def test_a_lead_with_no_one_pipeline_gets_show_only_and_one_with_nothing_none(world):
    s16 = world["codes"]["s16"]
    no_line = Statement(
        kind="lead", text="x", rule="pipeline_candidate", refs=[feature(world, "s16")]
    )
    nothing = Statement(kind="lead", text="x", rule="pipeline_candidate", refs=[])
    other_rule = Statement(kind="lead", text="x", rule="conflict", refs=[feature(world, "l01")])
    found, kept = ways(world, no_line, nothing, other_rule)
    assert found == [[("show", s16)], [], []]
    assert kept == {}  # show is Studio's own


def test_a_pipeline_lead_on_a_question_about_several_things_gets_no_way(world):
    read = context_of(world, "s15")
    read.asked_about = [world["codes"]["s15"], world["codes"]["s16"]]
    lead_ = Statement(
        kind="lead", text="x", rule="pipeline_candidate", refs=[feature(world, "l01")]
    )
    answer, _ = add_ways(Answer(statements=[lead_]), read, can_search=True)
    assert answer.statements[0].way == []


# A lead the model told in its own words, not as a lead (seen live, 2026-12-06): the
# lead's block (Figma section 34) comes from what code found, under the line that names
# the pipeline.


def test_a_pipeline_lead_told_in_words_gets_its_block_with_add_and_show(world):
    s15, s16, l01 = (world["codes"][c] for c in ("s15", "s16", "l01"))
    line_name, touching = feature_name(world["features"][l01]), feature_name(world["features"][s16])
    draft = {
        "statements": [
            {
                "kind": "answer",
                "text": f"It may be part of {line_name}: {touching} is drawn touching it and "
                "is in it. Lines drawn touching do not prove the pipes joined.",
            }
        ]
    }
    chat = Chat(world, [("read_context", {"section_id": s15})], draft)
    out = chat.ask("Which pipeline might this belong to?", [s15], press=False)
    prose, block = out["answer"]["statements"]
    assert prose["kind"] == "answer" and prose["way"] == []
    assert block["kind"] == "lead" and block["rule"] == "pipeline_candidate"
    assert block["text"] == f"May be part of {line_name}. A lead, not a fact."
    assert block["note"] == (
        f"{touching[:1].upper()}{touching[1:]} is drawn touching it and is in {line_name}. "
        "Drawn lines touching do not prove the pipes joined; you decide."
    )
    add, show = block["way"]
    assert (add["kind"], add["pipeline_id"], show["section_id"]) == ("add", l01, s16)

    [card] = press(chat, add)
    assert card["kind"] == "change_offer" and card["change"]["pipeline_id"] == l01
    assert chat.writer.bundles == []


def told(world, text, kind: StatementKind = "answer"):
    return Statement(kind=kind, text=text, refs=[feature(world, "s15")])


def blocks(world, *statements):
    read = context_of(world, "s15")
    read.asked_about = [world["codes"]["s15"]]
    answer, kept = add_ways(Answer(statements=list(statements)), read, can_search=True)
    return [(s.kind, [w.kind for w in s.way]) for s in answer.statements], kept


def test_the_pipeline_is_found_by_its_name_or_its_short_code(world):
    l01 = world["codes"]["l01"]
    found, kept = blocks(world, told(world, f"It may belong to pipeline {short_id(l01)}."))
    assert found == [("answer", []), ("lead", ["add", "show"])]
    assert [k["pipeline_id"] for k in kept.values()] == [l01]


def test_the_block_goes_under_the_first_line_naming_it_and_only_once(world):
    name = feature_name(world["features"][world["codes"]["l01"]])
    found, _ = blocks(
        world,
        told(world, "It is in no pipeline."),
        told(world, f"It may be part of {name}."),
        told(world, f"{name} has an owner."),
    )
    assert found == [
        ("answer", []),
        ("answer", []),
        ("lead", ["add", "show"]),
        ("answer", []),
    ]


def test_a_lead_the_model_wrote_as_a_lead_is_redrawn_as_the_block(world):
    s15 = world["codes"]["s15"]
    handle = lead(context_of(world, "s15"), "pipeline_candidate")["handle"]
    draft = {
        "statements": [
            {"kind": "lead", "text": "", "refs": [{"key": "l", "type": "lead", "id": handle}]}
        ]
    }
    chat = Chat(world, [("read_context", {"section_id": s15})], draft)
    [block] = chat.ask("Which pipeline is this?", [s15], press=False)["answer"]["statements"]
    assert block["text"].startswith("May be part of ") and block["note"].endswith("you decide.")


def test_a_lead_already_offering_the_pipeline_is_not_offered_twice(world):
    name = feature_name(world["features"][world["codes"]["l01"]])
    as_lead = Statement(
        kind="lead", text="x", rule="pipeline_candidate", refs=[feature(world, "l01")]
    )
    found, _ = blocks(world, as_lead, told(world, f"It may be part of {name}."))
    assert [kind for kind, _ in found] == ["lead", "answer"]


def test_a_fixed_line_or_an_unknown_naming_the_pipeline_gets_no_add(world):
    name = feature_name(world["features"][world["codes"]["l01"]])
    found, _ = ways(world, told(world, f"About {name}: no.", kind="refusal"))
    assert found == [[]]


def test_a_lead_told_in_words_about_several_things_gets_no_way(world):
    read = context_of(world, "s15")
    read.asked_about = [world["codes"]["s15"], world["codes"]["s16"]]
    name = feature_name(world["features"][world["codes"]["l01"]])
    answer, _ = add_ways(
        Answer(statements=[told(world, f"It may be part of {name}.")]), read, can_search=True
    )
    assert answer.statements[0].way == []


def test_search_pressed_on_an_unknown_fact_in_details_brings_the_search_card(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world)
    action = {"kind": "way", "section_id": s01, "attribute": "owner"}
    [card] = chat.ask("Search for the owner", action=action, press=False)["answer"]["statements"]
    assert card["kind"] == "search_offer" and card["search"]["section_id"] == s01
    assert chat.cite.inputs == []  # a card, not a search: nothing spent


def test_search_pressed_on_a_fact_cite_does_not_look_for_says_so(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world)
    action = {"kind": "way", "section_id": s01, "attribute": "commodity"}
    [line] = chat.ask("Search for the commodity", action=action, press=False)["answer"][
        "statements"
    ]
    assert line["text"].startswith("I cannot look for the commodity yet.")
