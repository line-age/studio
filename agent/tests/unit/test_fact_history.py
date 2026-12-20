"""Who changed one fact (Figma `128:429`, "Data activity", widget 1): every claim of a
section's fact and every review of one, newest first, then what holds now. Code builds it
from the section store serves; the model never writes it. Invented data only."""

import pytest

from evals.world import load_world
from src.answer.widgets import CountMeta, TimelineBlock
from src.flows.read_flow import asks_history
from src.worked_out.fact_history import ENTRIES, fact_history
from tests.unit.test_cite import Chat
from tests.unit.test_read_store import answer

SECTION = "00000000-0000-4000-8000-000000000001"


def claim(
    cid,
    value,
    at,
    *,
    status="accepted",
    kind="person",
    name=None,
    sources=("Sample Journal",),
    reviews=(),
    key="owner",
):
    return {
        "id": cid,
        "attribute_key": key,
        "value_text": value,
        "value_num": None,
        "value_unit": None,
        "valid_edtf": None,
        "status": status,
        "created_at": at,
        "asserted_by_kind": kind,
        **({"asserted_by_name": name} if name else {}),
        "citations": [{"source_id": s, "source_title": s} for s in sources],
        "reviews": list(reviews),
    }


def review(verdict, at, replaced_by=None):
    return {"verdict": verdict, "created_at": at, "replaced_by_claim_id": replaced_by}


def section(*claims, label: str | None = "Pell Creek to Orrin"):
    return {"id": SECTION, "kind": "section", "label": label, "claims": list(claims)}


def timeline(widget) -> TimelineBlock:
    [block] = widget.blocks
    assert isinstance(block, TimelineBlock)
    return block


def rows(widget):
    return [(e.who, e.did, e.what) for e in timeline(widget).entries]


# What Figma draws ------------------------------------------------------------------------


def test_an_accepted_find_is_one_change_at_its_accept_and_a_ruled_out_one_is_none():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "Kansas Natural Gas",
                    "2026-12-13T09:00:00+00:00",
                    status="rejected",
                    kind="pipeline",
                    name="example-import@0.1",
                    reviews=[review("reject", "2026-12-13T09:12:00+00:00")],
                ),
                claim(
                    "c2",
                    "Harlow Gas Company",
                    "2026-12-13T16:05:00+00:00",
                    kind="pipeline",
                    name="cite@0.2",
                    sources=("Sample Journal", "Sample Gazette"),
                    reviews=[review("accept", "2026-12-14T14:20:00+00:00")],
                ),
            )
        ],
        "owner",
    )
    assert widget is not None
    assert widget.tool == "history" and widget.title == "Owner of Pell Creek to Orrin"
    assert isinstance(widget.meta, CountMeta) and widget.meta.text == "1 change"
    assert rows(widget) == [
        ("A person", "accepted", "Harlow Gas Company · found by cite, 13 Dec 2026"),
    ]
    first = timeline(widget).entries[0]
    # Studio says it in the reader's own day and time; the day is said where it cannot.
    assert first.at == "2026-12-14T14:20:00+00:00" and first.when == "14 Dec 2026"
    assert timeline(widget).holds is not None
    assert timeline(widget).holds.model_dump() == {"value": "Harlow Gas Company", "cited": True}
    assert widget.source == "From the claims and their sources"
    assert [a.label for a in widget.actions] == ["Show in History"]
    assert widget.sets == {"history": [SECTION]}


def test_a_value_a_person_set_says_how_many_sources_or_that_it_was_typed():
    widget = fact_history(
        [
            section(
                claim("c1", "Alder Gas Co.", "2026-11-01T10:00:00+00:00", sources=("A", "B")),
                claim("c2", "Birch Gas Co.", "2026-11-02T10:00:00+00:00", sources=("Studio edit",)),
            )
        ],
        "owner",
    )
    assert widget is not None
    assert rows(widget) == [
        ("A person", "set", "Birch Gas Co. · by hand"),
        ("A person", "set", "Alder Gas Co. · 2 sources"),
    ]


def test_a_correction_says_what_it_replaced_and_is_not_told_twice():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "Alder Gas Co.",
                    "2026-11-01T10:00:00+00:00",
                    status="rejected",
                    reviews=[review("correct", "2026-11-03T10:00:00+00:00", "c2")],
                ),
                claim("c2", "Birch Gas Co.", "2026-11-03T10:00:00+00:00"),
            )
        ],
        "owner",
    )
    assert widget is not None
    assert rows(widget) == [
        ("A person", "replaced", "Alder Gas Co. with Birch Gas Co."),
        ("A person", "set", "Alder Gas Co. · 1 source"),
    ]
    assert timeline(widget).holds is not None
    assert timeline(widget).holds.value == "Birch Gas Co."


def test_a_correction_whose_new_claim_was_not_read_names_the_old_value_alone():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "Alder Gas Co.",
                    "2026-11-01T10:00:00+00:00",
                    status="rejected",
                    reviews=[review("correct", "2026-11-03T10:00:00+00:00", "gone")],
                )
            )
        ],
        "owner",
    )
    assert widget is not None
    assert rows(widget)[0] == ("A person", "replaced", "Alder Gas Co.")


def test_a_proposal_still_waiting_is_not_a_change():
    waiting = claim("c1", "Alder Gas Co.", "2026-11-01T10:00:00+00:00", status="candidate")
    assert fact_history([section(waiting)], "owner") is None
    widget = fact_history(
        [section(claim("c0", "Birch Gas Co.", "2026-10-01T10:00:00+00:00"), waiting)], "owner"
    )
    assert widget is not None
    assert rows(widget) == [("A person", "set", "Birch Gas Co. · 1 source")]


def test_with_nothing_accepted_now_what_holds_is_the_proposal_waiting():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "Alder Gas Co.",
                    "2026-11-01T10:00:00+00:00",
                    status="rejected",
                    reviews=[review("correct", "2026-11-03T10:00:00+00:00", "gone")],
                ),
                claim("c2", "Birch Gas Co.", "2026-11-04T10:00:00+00:00", status="candidate"),
            )
        ],
        "owner",
    )
    assert widget is not None
    assert [r[1] for r in rows(widget)] == ["replaced", "set"]
    assert timeline(widget).holds is not None
    assert timeline(widget).holds.model_dump() == {"value": "Birch Gas Co.", "cited": False}


def test_a_find_by_a_tool_with_no_name_is_a_tool_s():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "X Co.",
                    "2026-11-01T10:00:00+00:00",
                    kind="pipeline",
                    reviews=[review("accept", "2026-11-02T10:00:00+00:00")],
                )
            )
        ],
        "owner",
    )
    assert widget is not None
    assert rows(widget) == [
        ("A person", "accepted", "X Co. · found by A tool, 1 Nov 2026 · 1 source"),
    ]


def test_nothing_ever_claimed_for_the_fact_has_no_widget():
    other = claim("c1", "20 in", "2026-11-01T10:00:00+00:00", key="diameter")
    assert fact_history([section(other)], "owner") is None


def test_a_claim_with_no_time_or_no_value_in_words_is_left_out():
    no_time = claim("c1", "Alder Gas Co.", None)
    no_value = claim("c2", None, "2026-11-01T10:00:00+00:00")
    assert fact_history([section(no_time, no_value)], "owner") is None


def test_only_the_latest_changes_are_drawn_and_all_are_counted():
    many = [
        claim(f"c{i}", f"Co. {i}", f"2026-11-{i + 1:02d}T10:00:00+00:00")
        for i in range(ENTRIES + 2)
    ]
    widget = fact_history([section(*many)], "owner")
    assert widget is not None
    assert len(timeline(widget).entries) == ENTRIES
    assert isinstance(widget.meta, CountMeta) and widget.meta.text == f"{ENTRIES + 2} changes"
    assert timeline(widget).entries[0].what.startswith(f"Co. {ENTRIES + 1}")


def test_a_trace_merged_into_the_section_counts_as_its_own():
    merged = {
        "id": "m",
        "kind": "section",
        "claims": [claim("c9", "Merged Co.", "2026-11-05T10:00:00+00:00")],
    }
    widget = fact_history([section(), merged], "owner")
    assert widget is not None
    assert rows(widget) == [("A person", "set", "Merged Co. · 1 source")]


def test_a_time_that_is_not_one_is_said_as_given():
    widget = fact_history([section(claim("c1", "Alder Gas Co.", "sometime"))], "owner")
    assert widget is not None
    assert timeline(widget).entries[0].when == "sometime"


def test_an_unnamed_section_is_called_by_its_code():
    widget = fact_history(
        [section(claim("c1", "A", "2026-11-01T10:00:00+00:00"), label=None)], "owner"
    )
    assert widget is not None
    assert widget.title.startswith("Owner of section ")


# The words -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("words", "key"),
    [
        ("Who set the owner of this section?", "owner"),
        ("who changed its diameter", "diameter"),
        ("History of the operator", "operator"),
        ("When was the owner accepted?", "owner"),
        ("What changes to the owners were made?", "owner"),
        ("Who proposed the name?", "name"),
        ("who changed the size", "diameter"),
    ],
)
def test_words_that_ask_who_changed_a_fact(words, key):
    assert asks_history(words, "gas") == key


@pytest.mark.parametrize(
    ("network", "words", "key"),
    [
        ("electric", "who set the voltage?", "voltage"),
        ("electric", "who changed the size", "voltage"),
        ("road", "history of its lanes", "lanes"),
        ("road", "who changed the gauge", "gauge"),
        ("electric", "who changed its diameter", None),
    ],
)
def test_the_facts_asked_about_are_the_networks_own(network, words, key):
    assert asks_history(words, network) == key


@pytest.mark.parametrize(
    "words",
    ["Who owns it?", "Show me the history", "What changed this week?", "What is its diameter?"],
)
def test_words_that_do_not(words):
    assert asks_history(words, "gas") is None


# Through the graph -----------------------------------------------------------------------


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def test_asked_who_changed_the_owner_the_answer_comes_with_its_history(world):
    s02 = world["codes"]["s02"]  # an owner a person set
    chat = Chat(world, answer(s02, "A person set the owner."))
    out = chat.ask("Who changed the owner of this section?", [s02], press=False)
    statements = out["answer"]["statements"]
    assert [s["kind"] for s in statements] == ["answer", "widget"]
    widget = statements[1]["widget"]
    assert widget["tool"] == "history" and widget["meta"]["text"] == "1 change"
    [block] = widget["blocks"]
    assert [(e["who"], e["did"]) for e in block["entries"]] == [("A person", "set")]
    assert block["holds"]["cited"] is True
    assert widget["sets"] == {"history": [s02]}


def test_a_value_only_ruled_out_has_no_history(world):
    s04 = world["codes"]["s04"]  # a tool's owner, rejected by a person
    chat = Chat(world, answer(s04, "No owner is known."))
    out = chat.ask("Who changed the owner of this section?", [s04], press=False)
    assert [s["kind"] for s in out["answer"]["statements"]] == ["answer"]


def test_a_question_about_what_holds_now_has_no_history(world):
    s02 = world["codes"]["s02"]
    chat = Chat(world, answer(s02, "It is owned by Example Pipe Line Co."))
    out = chat.ask("Who owns it?", [s02], press=False)
    assert [s["kind"] for s in out["answer"]["statements"]] == ["answer"]


def test_a_fact_never_claimed_on_the_section_has_no_history(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, answer(s01, "Nobody has set it."))
    out = chat.ask("Who set the owner?", [s01], press=False)
    assert [s["kind"] for s in out["answer"]["statements"]] == ["answer"]


def test_a_proposal_a_person_corrected_tells_only_their_value():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "Alder Gas Co.",
                    "2026-11-01T10:00:00+00:00",
                    status="rejected",
                    kind="pipeline",
                    name="cite@0.2",
                    reviews=[review("correct", "2026-11-03T10:00:00+00:00", "c2")],
                ),
                claim("c2", "Birch Gas Co.", "2026-11-03T10:00:00+00:00"),
            )
        ],
        "owner",
    )
    assert widget is not None
    assert rows(widget) == [("A person", "set", "Birch Gas Co. · 1 source")]


def test_a_value_accepted_then_withdrawn_is_told_both_times():
    widget = fact_history(
        [
            section(
                claim(
                    "c1",
                    "Alder Gas Co.",
                    "2026-12-01T10:00:00+00:00",
                    status="rejected",
                    kind="pipeline",
                    name="cite@0.2",
                    reviews=[
                        review("accept", "2026-12-02T10:00:00+00:00"),
                        review("reject", "2026-12-10T10:00:00+00:00"),
                    ],
                )
            )
        ],
        "owner",
    )
    assert widget is not None
    assert rows(widget) == [
        ("A person", "rejected", "Alder Gas Co."),
        ("A person", "accepted", "Alder Gas Co. · found by cite, 1 Dec 2026"),
    ]
