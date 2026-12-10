"""A passage about another line is a lead, with the reason (R10, R11). Code's check on
the drawn line and the towns the passage names as its line's ends; no model.

The trap set (`evals/cite/data/other_line.jsonl`) is invented: real town names from
the public gazetteer, invented lines and passages. Each trap must be caught; each
correct case must stay a finding.
"""

import json
from pathlib import Path

import pytest

from src.cite import where
from src.cite.schemas import PlaceFact

CASES = [
    json.loads(line)
    for line in (Path(__file__).parents[2] / "evals/cite/data/other_line.jsonl")
    .read_text()
    .splitlines()
    if line
]


def lines_of(case):
    return [[tuple(p) for p in line] for line in case["line"]]


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["id"])
def test_the_trap_set(case):
    reason = where.other_line(case["text"], lines_of(case))
    assert (reason is not None) == case["expect_other_line"], reason
    facts = [PlaceFact(**f) for f in case["place_facts"]]
    town = where.town_ties(case["places_matched"], facts)
    assert (town is not None) == case["expect_lone_far_town"], town


def test_the_reason_names_the_line_and_says_why_in_plain_words():
    trap = next(c for c in CASES if c["id"] == "trap_end_town_off_the_line")
    reason = where.other_line(trap["text"], lines_of(trap))
    assert reason is not None
    assert reason.startswith("the passage is about a line between Wichita and Kansas City")
    assert "km from the drawn line" in reason


def test_ends_are_read_from_between_and_from_to():
    text = "connection was made at Emporia, between Wichita and Kansas City. From Wichita to Emporia is 12- inch pipe"
    assert where.named_ends(text) == [("Wichita", "Kansas City"), ("Wichita", "Emporia")]


def test_without_a_drawn_line_the_check_says_nothing():
    trap = CASES[0]
    assert where.other_line(trap["text"], []) is None
    assert where.town_ties(["Emporia"], []) is None


def test_counts_on_the_trap_set():
    """What the check rests on, said as numbers: traps caught of n, correct lost of m."""
    traps = [c for c in CASES if c["kind"] == "trap"]
    correct = [c for c in CASES if c["kind"] == "correct"]
    caught = sum(where.other_line(c["text"], lines_of(c)) is not None for c in traps)
    lost = sum(where.other_line(c["text"], lines_of(c)) is not None for c in correct)
    assert (caught, len(traps), lost, len(correct)) == (3, 3, 0, 8)


# Through the engine's graph, on the recorded page ----------------------------------------

SANDOVAL_TO_PATOKA = [[(-89.119, 38.612), (-89.10, 38.70), (-89.096, 38.754)]]
NEAR_PEORIA = [[(-89.70, 40.60), (-89.55, 40.80)]]


def _run(line, facts):
    from src.cite.graph import graph
    from tests.cite.support import DEC_14, DEC_14_QUOTE, context, scripted, section

    good = {
        "url": DEC_14,
        "quote": DEC_14_QUOTE,
        "claims": [{"attribute": "Ownership", "value": "Illinois Pipe Line Co."}],
    }
    raw = section(line=line, place_facts=facts)
    out = graph.invoke(
        {"section": raw}, context=context(scripted([("propose_claim", good)], "Done."))
    )
    [claim] = out["result"]["claims"]
    return claim


def test_a_passage_whose_ends_are_the_drawn_lines_stays_a_finding():
    facts = [
        {"name": "Sandoval", "metres": 0, "role": "end"},
        {"name": "Patoka", "metres": 0, "role": "end"},
    ]
    claim = _run(SANDOVAL_TO_PATOKA, facts)
    assert claim["kind"] == "finding" and "other_line" not in claim["flags"]


def test_the_same_passage_for_a_line_drawn_elsewhere_is_a_lead_with_its_reason():
    facts = [{"name": "Sandoval", "metres": 220_000, "role": "end"}]
    claim = _run(NEAR_PEORIA, facts)
    assert claim["kind"] == "lead"
    assert claim["flag_reasons"]["other_line"].startswith(
        "the passage is about a line between Sandoval and Patoka"
    )
    town = next(c for c in claim["checks"] if c["name"] == "town_near")
    assert not town["passed"] and town["note"].startswith("only Sandoval is named")
