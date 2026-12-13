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
    assert any("the number 11" in p for p in judged(text, "s01"))
    assert not any("statement 1" in p for p in judged(text, "s01", more=(found,)))


def test_the_persons_own_words_may_be_said_back():
    text = "No source says whether it reached Zebulon in 1955."
    assert judged(text, "s01", question="Did it reach Zebulon in 1955?") == []
    assert len(judged(text, "s01")) == 2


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
        ("Who operated it is unknown; its diameter is 20 in.", set()),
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
