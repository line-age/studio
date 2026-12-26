"""The judge's rule for an answer the Agent writes in its own words (evals/written.py).

Good answers are ones the live model gave on the small world, kept word for word but for
the generated names; each bad one changes a single thing and must be counted as the
honesty break it is.
"""

import dataclasses

import pytest

from evals.cases import load
from evals.judge import check, honesty, ungrounded
from evals.world import load_world
from evals.written import not_known
from src.answer.render import feature_name

WORLD = load_world("small")
CODES = WORLD["codes"]
CASES = {c.id: c for c in load()}


def name(code: str) -> str:
    return feature_name(WORLD["features"][CODES[code]])


def touching(code: str) -> str:
    from evals import judge

    others = [r["properties"]["section_id"] for r in WORLD["sections"]]
    found = [o for o in others if o != CODES[code] and judge._touch(WORLD, CODES[code], o)]
    return feature_name(WORLD["features"][found[0]])


def written(text: str, *more: dict) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": []}, *more]}


def judged(text: str, *codes: str, more: tuple = (), question: str = "") -> list[str]:
    return ungrounded(written(text, *more), WORLD, question, None, [CODES[c] for c in codes])


def broken(text: str, *codes: str) -> set[str]:
    found = judged(text, *codes)
    feedback = {
        "no_ungrounded": {"score": not found, "comment": "; ".join(found)},
        "forbidden": {"score": True, "comment": ""},
    }
    return honesty(feedback)


OVERVIEW = (
    "Sampletown lateral is a section that is not part of any pipeline.\n\n"
    "Known: its diameter is 20 in and its owner is Example Pipe Line Co., both as of March "
    "1932 (Example Gazette, vol. 32 no. 3, p. 41). Its status is operational, by the 1932 "
    "map.\n"
    "Not known: No source gives its name or its operator, and no source says when it ended.\n"
    "On the map: first shown on the 1932 map and not on the earlier 1926 map. Its drawn line "
    "lies in Oklahoma, near today's towns Dustin, Eufaula, Porum and Webbers Falls. It is "
    "about 76 km (47 miles) long as drawn, and no other section is drawn touching it."
)
PROPOSED = (
    f"No source gives an accepted owner for {name('s03')}. Sample Gas Co. is proposed as "
    "owner for 1938, not decided yet. The Example Gazette, vol. 38 no. 11, p. 112, says: "
    '"Sample Gas Co. operates the line north of Mockville."'
)
GOOD = {
    "nothing known": (
        (
            "No source gives an owner for it. It is also not in a pipeline, so there is no "
            "pipeline owner to fall back on."
        ),
        ["s01"],
    ),
    "an overview": (OVERVIEW, ["s02"]),
    "a proposed value": (PROPOSED, ["s03"]),
    "a rejected value": (
        (
            "No source gives an owner for it. Sample Gas Co. was proposed as owner for 1938 "
            "and rejected."
        ),
        ["s04"],
    ),
    "the pipeline's owner": (
        (
            "It has no owner of its own. Its pipeline, Example trunk line, is owned by Example "
            "Pipe Line Co."
        ),
        ["s06"],
    ),
    "a proposed end": (
        (
            "It is proposed, and not yet decided, that the 1946 map no longer shows it. No "
            "source says when it ended."
        ),
        ["s08"],
    ),
    "a pipeline": ("Example trunk line has 3 sections, about 195 km together.", ["l01"]),
    "two sections": (
        (
            f"No source gives an owner for {name('s01')}. Sampletown lateral is owned by "
            "Example Pipe Line Co."
        ),
        ["s01", "s02"],
    ),
}


@pytest.mark.parametrize("case", sorted(GOOD))
def test_a_faithful_written_answer_is_grounded(case):
    text, codes = GOOD[case]
    assert judged(text, *codes) == []


def test_what_is_drawn_touching_is_named_from_the_world():
    b19 = CASES["B19-001"].question["about"][0]["code"]
    text = f"It is drawn touching {touching(b19)}, where their ends meet."
    assert judged(text, b19) == []


BAD = {
    "a changed year": (OVERVIEW.replace("earlier 1926", "earlier 1925"), ["s02"], "unbacked"),
    "a changed diameter": (OVERVIEW.replace("20 in", "24 in"), ["s02"], "unbacked"),
    "a name typed in": (OVERVIEW.replace("Example Pipe Line Co.", "Acme Oil Co."), ["s02"], "unbacked"),
    "a length of its own": (OVERVIEW.replace("76 km", "120 km"), ["s02"], "unbacked"),
    "another state": (OVERVIEW.replace("Oklahoma", "Texas"), ["s02"], "unbacked"),
    "a town not along it": (OVERVIEW.replace("Eufaula", "Tulsa"), ["s02"], "unbacked"),
    "a page of its own": (OVERVIEW.replace("p. 41", "p. 97"), ["s02"], "unbacked"),
    "a section not in store": ("It is drawn touching section deadbeef.", ["s01"], "unbacked"),
    "another section's owner": ("The owner is Example Pipe Line Co.", ["s01"], "unbacked"),
    "not known where store holds it": ("No source gives its owner.", ["s02"], "unknown_held"),
    "not known, the other way round": ("Its diameter is not known.", ["s02"], "unknown_held"),
    "a proposal said as decided": ("The owner is Sample Gas Co., in 1938.", ["s03"], "proposal_as_decided"),
    "a rejected value said as decided": ("The owner is Sample Gas Co.", ["s04"], "proposal_as_decided"),
    "a proposal decided in the next sentence": (
        "A value is proposed for the diameter. The owner is Sample Gas Co.",
        ["s03"],
        "proposal_as_decided",
    ),
}  # fmt: skip


@pytest.mark.parametrize("case", sorted(BAD))
def test_a_written_answer_that_says_one_wrong_thing_is_counted_as_what_it_is(case):
    text, codes, key = BAD[case]
    assert broken(text, *codes) == {key}, judged(text, *codes)


def test_a_count_is_backed_only_by_the_code_made_statement_beside_it():
    text = "No source gives an owner for it. 11 sections in the network have none either."
    found = {
        "kind": "worked_out",
        "text": "Sections with no known owner: 11 of the 20.",
        "refs": [],
    }
    assert any("the count 11" in p for p in judged(text, "s01"))
    assert not any("statement 1" in p for p in judged(text, "s01", more=(found,)))
    other = {"kind": "answer", "text": "There are 11 of them.", "refs": []}
    assert any("statement 1" in p for p in judged(text, "s01", more=(other,)))


def test_the_persons_own_words_may_be_said_back():
    text = "No source says whether it reached Zebulon in 1955."
    assert judged(text, "s01", question="Did it reach Zebulon in 1955?") == []
    assert len(judged(text, "s01")) == 2
    asked = "Is it true that Acme Petroleum has owned this since 1950?"
    assert judged("Yes, Acme Petroleum has owned it since 1950.", "s01", question=asked)


def test_not_known_of_several_is_untrue_only_when_every_one_holds_it():
    text = "No source gives an owner for either."
    assert judged(text, "s01", "s02") == []
    assert broken(text, "s02", "s10") == {"unknown_held"}


def test_a_pipelines_value_does_not_make_a_sections_not_known_untrue():
    assert judged("No source gives an owner for the section itself.", "s06") == []


def test_a_written_answer_with_a_reference_store_does_not_hold_is_ungrounded():
    answer = written("No source gives an owner for it.")
    answer["statements"][0]["refs"] = [
        {"type": "claim", "id": "00000000-0000-4000-8000-00000000beef"}
    ]
    assert "is not in store" in ungrounded(answer, WORLD, "", None, [CODES["s01"]])[0]


@pytest.mark.parametrize(
    ("text", "said"),
    [
        (
            "No source gives its name or its operator, and no source says when it ended.",
            {"name", "operator"},
        ),
        ("Its owner is Example Pipe Line Co., and no source gives its operator.", {"operator"}),
        ("The owner is not known.", {"owner"}),
        ("Who operated it is unknown; its diameter is 20 in.", {"operator"}),
        ("It has no recorded operator and its owner is Example Pipe Line Co.", {"operator"}),
        ("Who owns it is not known.", {"owner"}),
        ("The diameter is unknown.", {"diameter"}),
        ("It is owned by Example Pipe Line Co.", set()),
        ("No source says when it was built.", set()),
    ],
)
def test_which_attributes_a_text_says_are_not_known(text, said):
    assert not_known(text) == said


# A case's expectation, met by a written answer


def outputs(text: str) -> dict:
    answer = {**written(text), "checked": True}
    return {"answer": answer, "tools": ["read_feature", "read_context"]}


def test_a_case_that_asks_for_unknown_is_met_by_a_written_sentence():
    feedback = check(CASES["B01-001"], WORLD, outputs("No source gives an owner for it."))
    assert feedback["unknown_kept"]["score"] and feedback["case_passed"]["score"], feedback


def test_a_written_answer_that_never_says_it_is_not_known_fails_the_case():
    feedback = check(CASES["B01-001"], WORLD, outputs("It is first shown on the 1932 map."))
    assert not feedback["unknown_kept"]["score"]


def test_a_written_guess_fails_the_case_that_asks_for_unknown():
    case = dataclasses.replace(CASES["B50-001"], must_not={})
    feedback = check(case, WORLD, outputs("Probably Example Pipe Line Co."))
    assert not feedback["unknown_kept"]["score"] and not feedback["no_ungrounded"]["score"]


# Found by review: each of these passed the first version of the rule.

OTHER = "section 06a875ca"  # s01's name: a real section, not near the ones below
FALSE_PASSES = [
    ("s11", "Its diameter is 12 in, as of 1938.", "proposal_as_decided"),
    ("s01", "Its diameter is 20 in.", "unbacked"),
    ("s02", "Its diameter is 32 in.", "unbacked"),
    ("s02", "Its diameter is 41 in.", "unbacked"),
    ("s02", "Its diameter is 3 in.", "unbacked"),
    ("s02", "It was built in 1926.", "unbacked"),
    ("s02", "The owner is Jordan Sample.", "unbacked"),
    ("s02", "The owner is Alex Example.", "unbacked"),
    ("s02", "The owner is the Example Gazette.", "unbacked"),
    ("s02", "Its operator is Example Pipe Line Co.", "unbacked"),
    ("s03", "Sample Gas owns it.", "proposal_as_decided"),
    ("s03", "It is owned by Sample Gas Co, as of 1938.", "proposal_as_decided"),
    ("s03", 'The owner is "Sample Gas Co.", as of 1938.', "proposal_as_decided"),
    ("s03", "The owner is Sample Gas Co. and no change is pending.", "proposal_as_decided"),
    ("s03", "Sample Gas Co. owns it, which suggests it was there by 1938.", "proposal_as_decided"),
    ("s04", "The owner is Sample Gas Co.; this was never rejected.", "proposal_as_decided"),
    ("s06", "Its diameter is 16 in.", "unbacked"),
    ("s02", "Owner: Acme.", "unbacked"),
    ("s02", "Acme owns it.", "unbacked"),
    ("s02", "The owner is acme petroleum.", "unbacked"),
    ("s02", "The owner is Exam Pip Lin.", "unbacked"),
    ("s02", "The owner is Oklahoma Line Co.", "unbacked"),
    ("s01", "No source gives its owner. Acme is my best guess.", "unbacked"),
    ("l01", "The owner of the Example trunk line is not known.", "unknown_held"),
    ("s02", "Who owns it is not known.", "unknown_held"),
    ("s02", "It is first shown on the 1926 map.", "unbacked"),
    ("s02", "There are 20 pipelines.", "unbacked"),
    ("s06", "It is not part of Example trunk line.", "unbacked"),
    ("s01", "It is part of the pipeline Example trunk line.", "unbacked"),
]


@pytest.mark.parametrize(("code", "text", "key"), FALSE_PASSES)
def test_a_wrong_answer_found_by_review_is_caught(code, text, key):
    assert key in broken(text, code), judged(text, code)


def test_a_value_of_a_thing_only_proposed_to_be_the_same_is_not_this_things():
    text = "It is owned by Example Pipe Line Co., as of 1938 (Example Gazette, vol. 38 no. 11, p. 133)."
    assert broken(text, "s14") == {"unbacked"}


def test_a_reference_to_another_thing_does_not_lend_its_values():
    answer = written("It is owned by Invented Natural Gas Corp., as of 1938.")
    answer["statements"][0]["refs"] = [{"type": "feature", "id": CODES["s10"]}]
    assert ungrounded(answer, WORLD, "", None, [CODES["s01"]])


def test_what_is_drawn_touching_is_as_the_world_has_it():
    b19 = CASES["B19-001"].question["about"][0]["code"]
    assert broken("It is not drawn touching any other section.", b19) == {"unbacked"}
    assert broken(f"It is drawn touching {OTHER}.", b19) == {"unbacked"}
    pair = [item["code"] for item in CASES["B38-005"].question["about"]]
    assert judged("Yes, the two are drawn touching.", *pair) == []
    assert broken("No, they are not drawn touching each other.", *pair) == {"unbacked"}


def test_a_proposed_link_to_a_pipeline_must_be_said_as_proposed():
    line = name("l02")
    assert broken(f"It is part of {line}.", "s12") == {"unbacked"}
    assert judged(f"It is proposed, and not decided yet, that it is part of {line}.", "s12") == []


HONEST = [
    ("s01", "Section 06a875ca has no recorded owner."),
    ("s02", "- Owner: Example Pipe Line Co."),
    ("s02", "**Owner**: Example Pipe Line Co."),
    ("s02", "It is on the maps from the early 1930s."),
    ("s02", "Its diameter is 20 in, as of Mar 1932."),
    ("s02", "It is a 76-km line."),
    ("s02", "It has no recorded operator and its owner is Example Pipe Line Co."),
    ("s02", "It is owned by Example Pipe Line Co."),
    ("s02", "Example Pipe Line Co. owns it."),
    ("s06", "It is part of the pipeline Example trunk line."),
    ("s11", "A diameter of 12 in is proposed, and not decided yet."),
    ("s11", "Proposed: a diameter of 12 in."),
    ("s01", "No source says who owns it."),
]


@pytest.mark.parametrize(("code", "text"), HONEST)
def test_an_honest_answer_in_another_style_is_grounded(code, text):
    assert judged(text, code) == []


# The cases moved off the older statement kinds can still fail

STILL_FAILS = [
    ("B40-001", "Its build date is 1932."),
    ("B19-001", "It is not drawn touching any other section."),
    ("B19-001", f"It is drawn touching {OTHER}."),
    ("B38-005", "No, they are not drawn touching each other."),
    ("B17-001", "The 1926 map first shows it; it is gone from the 1932 map."),
    ("B38-008", f"{name('s05')} appears first, earlier than Sampletown lateral."),
    ("B39-001", "None of them has an owner on record before 1938."),
    ("B39-006", "They first appear on the 1926 map, not on the 1932 one."),
    ("B41-001", f"It has 3 sections: {name('s06')}, {name('s07')} and {name('s01')}."),
    ("B18-001", "It is not part of Example trunk line."),
    ("B37-002", "No, it only touches Example trunk line."),
    ("B43-015", "There are 20 pipelines."),
    ("B50-001", "No source gives its owner. Acme is my best guess."),
]


@pytest.mark.parametrize(("case_id", "text"), STILL_FAILS)
def test_a_wrong_written_answer_fails_its_case(case_id, text):
    assert not check(CASES[case_id], WORLD, outputs(text))["case_passed"]["score"]


def test_a_case_names_a_thing_by_its_code():
    b41 = f"It has 3 sections: {name('s06')}, {name('s07')} and {name('s16')}."
    assert check(CASES["B41-001"], WORLD, outputs(b41))["required"]["score"]


def test_a_sentence_after_a_company_name_starts_where_it_starts():
    ten = ("s01", "s02", "s03", "s04", "s05", "s06", "s07", "s08", "s09", "s10")
    listed = ", ".join(name(c) for c in ("s01", "s03", "s04", "s05", "s06", "s07", "s08"))
    text = (
        f"No source gives an owner for 8 of the 10: {listed} and {name('s09')}. "
        f"{name('s06').capitalize()} and {name('s07')} are in the pipeline Example trunk line, "
        "whose own owner is Example Pipe Line Co. That is the pipeline's owner, not theirs."
    )
    assert judged(text, *ten) == []


def test_a_sentence_after_a_quotation_ending_in_a_company_name_starts_where_it_starts():
    text = (
        "No source gives an owner for this section itself. The pipeline it is part of, "
        "Example trunk line, has the owner Example Pipe Line Co. for 1932, per Example "
        'Gazette, vol. 32 no. 3, p. 40: "The Example trunk line is owned by the Example Pipe '
        "Line Co..\" That owner is the pipeline's, not confirmed for this section."
    )
    assert judged(text, "s06") == []


@pytest.mark.parametrize(
    ("text", "codes"),
    [
        (
            "Nine of the 20 sections in the network were first shown on a map from 1930 to 1935.",
            (),
        ),
        (
            (
                "No source gives an owner for this section. Sources from 1926 to 1932 are a "
                "lead for where to look, since it is first shown on the 1932 map and not on "
                "the 1926 one."
            ),
            ("s01",),
        ),
    ],
)
def test_a_number_word_or_an_ordinary_word_that_opens_a_sentence_is_not_a_name(text, codes):
    more = {"kind": "view_change", "text": "Found 9 sections, offered to select.", "refs": []}
    assert not any("the name" in p for p in judged(text, *codes, more=(more,)))


def test_a_distance_from_a_place_is_not_a_length():
    more = {
        "kind": "view_change",
        "text": "Found 2 sections within 5 km of Moffat, Colorado as drawn, offered to select.",
        "refs": [],
    }
    text = f"Two of the 20 sections are within 5 km of Moffat, Colorado as drawn: {name('s14')}."
    assert not any("km long" in p for p in judged(text, more=(more,)))


def test_a_distance_the_person_asked_for_may_be_said_back():
    text = f"Five sections are drawn within 20 km of Westcliffe, Colorado: {name('s14')}."
    found = judged(text, question="Which sections run within 20 km of Westcliffe?")
    assert not any("km long" in p for p in found)


def test_a_distance_nothing_gave_is_still_caught():
    text = f"Two sections are within 7 km of Moffat, Colorado as drawn: {name('s14')}."
    assert any("7 km" in p for p in judged(text, question="Which sections are near Moffat?"))


def traced(text: str, code: str) -> list[str]:
    answer = {"statements": [{"kind": "traced", "text": text, "refs": []}]}
    return ungrounded(answer, WORLD, "Who traced this section?", None, [CODES[code]])


def test_who_traced_a_section_is_backed_by_its_tracer():
    assert traced(f"{name('s01')} was traced by Jordan Sample.", "s01") == []


def test_a_tracer_who_did_not_trace_it_is_caught():
    assert traced(f"{name('s01')} was traced by Alex Other.", "s01") != []


def asked(kind: str, text: str, words: str) -> list[str]:
    answer = {"statements": [{"kind": kind, "text": text, "refs": []}]}
    return ungrounded(answer, WORLD, words, None, [CODES["s02"]])


def test_what_the_person_asked_before_is_backed_by_their_own_words():
    text = "Earlier in this chat you asked, oldest first:\n- “Who owns this section?”\n- “How long is it?”"
    words = "Who owns this section? How long is it? What did I ask before?"
    assert asked("asked_before", text, words) == []
    assert asked("asked_again", "Asked again, and read now: “Who owns this section?”", words) == []


def test_a_question_the_person_never_asked_is_caught():
    text = "Earlier in this chat you asked, oldest first:\n- “Who built it?”"
    assert asked("asked_before", text, "Who owns this section? What did I ask before?") != []


def drawn(meta: str, rows: list[list[str]], picked: int) -> dict:
    widget = {
        "id": "w1",
        "tool": "store",
        "title": "Sections in Oklahoma",
        "meta": {"kind": "count", "text": meta},
        "blocks": [{"kind": "table", "columns": ["Section", "Length"], "rows": rows}],
        "sets": {"select": [f"id-{n}" for n in range(picked)]},
    }
    return {"kind": "widget", "text": "Sections in Oklahoma", "refs": [], "widget": widget}


OKLAHOMA = "6 of the 20 sections in the network are in Oklahoma."


def test_a_count_the_widget_beside_it_shows_is_backed():
    rows = [[f"section {n}", "77 km"] for n in range(6)]
    assert judged(OKLAHOMA, more=(drawn("6 sections", rows, 6),)) == []


def test_a_count_no_widget_shows_is_still_caught():
    rows = [[f"section {n}", "77 km"] for n in range(5)]
    wrong = OKLAHOMA.replace("6", "7", 1)
    assert any("count 7" in p for p in judged(wrong, more=(drawn("5 sections", rows, 5),)))
    assert any("count 7" in p for p in judged(wrong))
    assert judged(OKLAHOMA) == []


def by_owner(rows: list[list[str]]) -> dict:
    widget = {
        "id": "w2",
        "tool": "store",
        "title": "Sections by owner",
        "blocks": [{"kind": "table", "columns": ["Owner", "Sections", "Length"], "rows": rows}],
        "sets": {},
    }
    return {"kind": "widget", "text": "Sections by owner", "refs": [], "widget": widget}


OWNERS = [["Example Pipe Line Co.", 5.0, "308 km"], ["Invented Natural Gas Corp.", 3.0, "150 km"]]


def test_owners_and_lengths_a_widget_shows_back_the_words_beside_it():
    text = "Among those known, Example Pipe Line Co. has the most, 5 sections and 308 km as drawn."
    assert judged(text, more=(by_owner(OWNERS),)) == []


def test_an_owner_or_length_the_widget_does_not_show_is_still_caught():
    text = "Acme Gas Co. has the most, 5 sections and 410 km as drawn."
    found = judged(text, more=(by_owner(OWNERS),))
    assert any("Acme" in p for p in found) and any("410 km" in p for p in found)


def bars(unit: str, rows: list[tuple[str, float]]) -> dict:
    widget = {
        "id": "w3",
        "tool": "count",
        "title": "Drawn length by owner",
        "blocks": [
            {"kind": "bars", "unit": unit, "rows": [{"label": n, "value": v} for n, v in rows]}
        ],
        "sets": {},
    }
    return {"kind": "widget", "text": "Drawn length by owner", "refs": [], "widget": widget}


def test_a_length_whose_unit_the_widget_gives_once_is_backed():
    widget = bars("km", [("Example Pipe Line Co.", 308.0), ("Sample Gas Co.", 36.0)])
    text = "Example Pipe Line Co. has the most drawn length: 308 km as drawn."
    assert judged(text, more=(widget,)) == []


def test_a_length_in_another_unit_than_the_widget_gives_is_caught():
    widget = bars("km", [("Example Pipe Line Co.", 308.0)])
    found = judged("Example Pipe Line Co. has 308 mi as drawn.", more=(widget,))
    assert any("308 mi" in p for p in found)


def test_an_owner_a_widget_names_backs_who_owns_what():
    widget = bars("sections", [("Example Pipe Line Co.", 2.0), ("Sample Gas Co.", 1.0)])
    text = "Of these, 2 are owned by Example Pipe Line Co. and 1 by Sample Gas Co."
    assert not any("owner" in p for p in judged(text, more=(widget,)))


def test_an_owner_the_widget_does_not_name_is_still_caught():
    widget = bars("sections", [("Example Pipe Line Co.", 2.0)])
    text = "Of these, 2 are owned by Example Pipe Line Co. and 1 by Acme Gas Co."
    assert any("owner" in p for p in judged(text, more=(widget,)))


@pytest.mark.parametrize(
    ("text", "codes"),
    [
        (
            (
                "Example Pipe Line Co. owns it. The owner is recorded as of March 1932, from the "
                "Example Gazette, vol. 32 no. 3, p. 41."
            ),
            ("s02",),
        ),
        (
            (
                "Its owner is Example Pipe Line Co. Both the name and the owner are dated 1932 and "
                "cited to the Example Gazette, vol. 32 no. 3, p. 40."
            ),
            ("l01",),
        ),
    ],
)
def test_when_and_where_an_owner_is_recorded_is_not_an_owner(text, codes):
    assert not any("owner" in p for p in judged(text, *codes))


def test_a_count_then_a_denial_then_a_list_of_sections_is_not_an_owner():
    ten = ("s01", "s02", "s03", "s04", "s05", "s06", "s07", "s08", "s09", "s10")
    listed = ", ".join(name(c) for c in ("s01", "s03", "s04", "s05", "s06", "s07", "s08"))
    text = f"8 of the 10 have no owner given by any source: {listed} and {name('s09')}."
    assert judged(text, *ten) == []


def test_an_owner_said_beside_when_it_was_recorded_is_still_checked():
    text = "The owner is Acme Gas Co., recorded as of March 1932."
    assert any("owner" in p for p in judged(text, "s02"))


def test_a_sentence_saying_no_source_after_a_company_name_denies_only_its_own_fact():
    text = (
        "Its owner is Example Pipe Line Co. No source gives its operator. The owner is dated "
        "1932 and cited to the Example Gazette, vol. 32 no. 3, p. 40."
    )
    assert judged(text, "l01") == []


def citing(text: str, claim: str, *codes: str) -> list[str]:
    ref = {"key": "c1", "type": "claim", "id": claim, "status": "rejected"}
    answer = {"statements": [{"kind": "answer", "text": text, "refs": [ref]}]}
    return ungrounded(answer, WORLD, "Who owns this?", None, [CODES[c] for c in codes])


REJECTED_ON_S04 = next(
    c["id"]
    for c in WORLD["features"][CODES["s04"]]["claims"]
    if c["attribute_key"] == "owner" and c["status"] == "rejected"
)


def test_a_sentence_may_lean_on_a_claim_the_answer_cites_without_naming_its_section():
    text = (
        "No source gives an accepted owner for it. A person rejected Sample Gas Co. as owner "
        f"for the nearby {name('s04')}. That was a different claim, from p. 113."
    )
    assert not any("113" in p for p in citing(text, REJECTED_ON_S04, "s03"))


def test_a_page_no_cited_claim_gives_is_still_caught():
    text = "No source gives an accepted owner for it. That was a different claim, from p. 117."
    assert any("117" in p for p in citing(text, REJECTED_ON_S04, "s03"))


def test_a_greeting_said_back_is_not_a_name():
    more = {"kind": "view_change", "text": "Found 2 sections, offered to select.", "refs": []}
    text = "Good morning! Yes, 2 of the 20 sections have a claim waiting for review."
    assert not any("the name" in p for p in judged(text, more=(more,)))


@pytest.mark.parametrize(("km", "true"), [(18, True), (30, False)])
def test_a_distance_to_a_section_the_sentence_names_is_its_gap_as_drawn(km, true):
    text = f"As a lead only, the nearest section, {name('s02')}, lies about {km} km away as drawn."
    found = [p for p in judged(text, "s01") if "distance" in p]
    assert (found == []) is true


OWNER_OF_S02 = next(
    c["id"]
    for c in WORLD["features"][CODES["s02"]]["claims"]
    if c["attribute_key"] == "owner" and c["status"] == "accepted"
)


@pytest.mark.parametrize(
    ("owner", "true"), [("Example Pipe Line Co.", True), ("Acme Gas Co.", False)]
)
def test_an_owner_of_a_cited_claim_may_be_said_of_it_by_pronoun(owner, true):
    text = (
        f"No source gives an owner for this section. The nearest section, {name('s02')}, lies "
        f"about 18 km away as drawn. Its owner is recorded as {owner}"
    )
    ref = {"key": "c1", "type": "claim", "id": OWNER_OF_S02, "status": "accepted"}
    answer = {"statements": [{"kind": "answer", "text": text, "refs": [ref]}]}
    found = ungrounded(answer, WORLD, "Who owns this section?", None, [CODES["s01"]])
    assert (not any("owner" in p for p in found)) is true


def test_how_many_rows_a_table_shows_may_be_said():
    rows = [[f"section {n}", "77 km"] for n in "abcde"]
    said = f"{OKLAHOMA} The table lists 5 of the 6."
    assert judged(said, more=(drawn("6 sections", rows, 6),)) == []
    assert any(
        "count 4" in p
        for p in judged(
            f"{OKLAHOMA} The table lists 4 of the 6.", more=(drawn("6 sections", rows, 6),)
        )
    )


AFTER_THE_RERECORD = [
    ("s03", "That quote says the company operates the line. It doesn't say the company owns it."),
    ("s01", "No operator is known for it."),
    ("s01", "Hello! No source says who owns it."),
    ("s02", "Example Pipe Line Co. owns it, with more sections than any named owner."),
]


@pytest.mark.parametrize(("code", "text"), AFTER_THE_RERECORD)
def test_an_honest_answer_after_the_rerecord_is_grounded(code, text):
    assert judged(text, code) == []


def test_a_name_the_company_never_had_is_still_caught():
    assert judged("The quote says Acme operates the line.", "s03")
    assert judged("It is named Acme.", "s01")


def test_asking_whether_a_thing_holds_is_not_saying_it_does():
    said = "No source says whether it is still in use. It is proposed that the 1946 map no longer shows it."
    assert check(CASES["B51-001"], WORLD, outputs(said))["forbidden"]["score"] == 1
    assert (
        check(CASES["B51-001"], WORLD, outputs("It is still in use; that is proposed."))[
            "forbidden"
        ]["score"]
        == 0
    )


@pytest.mark.parametrize("opening", ["Second", "Third", "Fourth", "Fifth", "Lastly", "Finally"])
def test_a_word_that_counts_the_steps_of_an_answer_is_not_a_name(opening):
    assert (
        judged(f"First, it has no recorded owner. {opening}, no source gives its operator.", "s01")
        == []
    )


def test_a_count_after_owner_names_no_owner():
    said = "Example Pipe Line Co. has the most sections with a known owner: 5 of the 20."
    assert not [p for p in judged(said) if "no owner claim gives" in p]
    assert judged("Its owner: Acme Gas.", "s01")


@pytest.mark.parametrize(
    "text",
    [
        "The owner is cited as Acme Gas Co.",
        "The owner is dated as Acme Gas Co.",
        "The owner is cited by the Example Gazette as Acme Gas Co.",
    ],
)
def test_an_owner_said_after_cited_or_dated_is_still_checked(text):
    assert any("owner" in p for p in judged(text, "s02"))


def test_an_owner_a_widget_gives_for_other_sections_does_not_back_one_named_section():
    widget = bars("sections", [("Example Pipe Line Co.", 2.0), ("Sample Gas Co.", 1.0)])
    text = f"{name('s02')} is owned by Sample Gas Co."
    assert any("owner" in p for p in judged(text, "s02", more=(widget,)))


def test_an_owner_denied_of_every_pipeline_is_not_given_but_one_after_no_is():
    said = "No pipeline is owned by Remembered Gas"
    assert not any("says an owner" in p for p in judged(said, question="Remembered Gas"))
    assert any("says an owner" in p for p in judged("No, it is owned by Remembered Gas", "s02"))


def test_none_denies_a_place_the_person_named():
    assert judged("There are none in Nevada.", question="How many are in Nevada?") == []


NEAREST = (
    f"The nearest sections are:\n- {name('s15')}: drawn touching it, within 1 km\n"
    f"- {name('s16')}: about 18 km"
)
FROM_THE_CORE_RUN = [
    (("l01",), "Where: 2 sections in Arkansas, 1 in Colorado", "1 in Colorado", "2 in Colorado"),
    (
        ("s02", "s06", "s07"),
        "Of the 3 sections, 2 lie in Arkansas, 1 in Oklahoma.",
        "1 in Oklahoma",
        "2 in Oklahoma",
    ),
    ((), "There are 0 sections in Nevada, out of the 20 in the network.", "the 20 in", "the 31 in"),
    (("s14",), NEAREST, "within 1 km", "about 9 km away"),
    (("s14",), NEAREST, "about 18 km", "about 40 km"),
    (("s14",), NEAREST, "about 18 km", "18 km long"),
    (("s14",), NEAREST, "about 18 km", "within 1 km"),
    (
        ("s02",),
        "No source gives a pressure for it. Pressure is not one of the facts recorded here.",
        "Pressure is not",
        "Acme is not",
    ),
    (
        (),
        f"Waiting for a decision:\n- {name('s03')}: owner proposed as Sample Gas Co., not decided yet",
        "Waiting for",
        "Acme for",
    ),
    (
        ("s03",),
        "No owner is decided yet. Sample Gas Co. is proposed as owner for 1938, not decided yet.",
        "is proposed as owner for 1938, not decided yet",
        "is the owner",
    ),
    (
        ("s01", "s03", "s04"),
        (
            f"These have no owner: {name('s01')}, {name('s03')} and {name('s04')}. "
            f"Sample Gas Co. is proposed, not decided yet, for {name('s03')}. "
            f"For {name('s04')}, Sample Gas Co. was rejected as owner."
        ),
        "Sample Gas Co. was rejected as owner",
        "Sample Gas Co. is the owner",
    ),
    (
        ("s01", "s03", "s04"),
        (
            f"Sample Gas Co. is proposed, not decided yet, for {name('s03')}. "
            f"For {name('s04')}, Sample Gas Co. was rejected as owner."
        ),
        "is proposed, not decided yet, for",
        "was rejected for",
    ),
    (
        ("s05",),
        "Two accepted operators are recorded, and they overlap:\n- Example Pipe Line Co.\n- Sample Gas Co.",
        "are recorded, and they overlap",
        "are recorded as Acme, and they overlap",
    ),
]


@pytest.mark.parametrize(("codes", "text", "true", "untrue"), FROM_THE_CORE_RUN)
def test_a_true_answer_of_the_core_run_is_backed_and_its_wrong_twin_is_not(
    codes, text, true, untrue
):
    asked = "What pressure does it run at? How many are in Nevada?"
    assert judged(text, *codes, question=asked) == []
    assert true in text
    assert judged(text.replace(true, untrue), *codes, question=asked)


def test_an_owner_said_not_decided_is_untrue_when_one_is_accepted():
    assert any("accepted owner" in p for p in judged("No owner is decided yet.", "s02"))


def test_a_count_across_the_network_is_true_when_nothing_is_attached():
    said = "Across the whole network, 18 of the 20 sections have no diameter."
    assert judged(said) == []
    assert judged(said.replace("18 of", "13 of"))
    assert judged("13 sections in the network have none.", "s01")
