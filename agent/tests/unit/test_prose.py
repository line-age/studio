"""An answer in the model's own words (prose.py): free in how it is said, held to what
the tools returned in what it says. On the invented world."""

import pytest

from evals.world import FakeStore, load_world
from src.answer.grounding import problems_of, reads_from
from src.answer.render import render
from src.answer.schemas import Draft
from tests.support import bound_tools


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def said(world, text, *codes, words="Tell me about it", pipeline=None):
    tools = bound_tools(FakeStore(world).client())
    artifacts = [tools[0].func(world["codes"][c])[1] for c in codes]
    artifacts += [tools[1].func(world["codes"][c])[1] for c in codes if c.startswith("s")]
    if pipeline:
        artifacts += [tools[0].func(world["codes"][pipeline])[1]]
        artifacts += [tools[4].func(world["codes"][pipeline])[1]]
    read = reads_from(artifacts)
    read.words = words
    read.asked_about = [world["codes"][c] for c in (*codes, *([pipeline] if pipeline else []))]
    draft = Draft.model_validate({"statements": [{"kind": "answer", "text": text}]})
    answer = render(draft, read)
    return answer.statements[0], problems_of(draft, answer, read)


def test_an_answer_in_plain_words_with_values_that_were_read_passes(world):
    statement, problems = said(
        world,
        "It is owned by Example Pipe Line Co., by March 1932, and has a diameter of 20 in. "
        "No source names its operator. It lies in Oklahoma and is about 76 km (47 miles) "
        "long as drawn.",
        "s02",
    )
    assert problems == []
    assert statement.kind == "answer"
    # The claims whose values it states are what it rests on: their sources show beside it.
    assert {r.attribute for r in statement.refs if r.type == "claim"} == {"owner", "diameter"}


def test_a_pipeline_is_told_in_one_paragraph(world):
    statement, problems = said(
        world,
        "It is the pipeline Example trunk line, owned by Example Pipe Line Co. It has 3 "
        "sections, together about 195 km (121 miles) long as drawn, in Arkansas and "
        "Colorado.",
        pipeline="l01",
    )
    assert problems == []
    assert statement.text.startswith("It is the pipeline Example trunk line")


@pytest.mark.parametrize(
    ("text", "why"),
    [
        ("It is owned by Standard Oil.", "the name 'Standard' is in nothing that was read"),
        ("It is about 90 km long as drawn.", "the number 90 is in nothing that was read"),
        ("It has a diameter of 24 in.", "the number 24 is in nothing that was read"),
        ("It was built in 1932.", "'built' goes beyond what was read"),
        ("It is connected to another line.", "'connected' goes beyond what was read"),
        # A denial in an earlier clause, or too far back, takes nothing back.
        (
            "It is not in a pipeline. It is connected to another line.",
            "'connected' goes beyond what was read",
        ),
        (
            "No source names its operator, but it was built in 1932.",
            "'built' goes beyond what was read",
        ),
        (
            (
                "Nothing says who owns it, though the line drawn west of here is plainly "
                "joined to it."
            ),
            "'joined' goes beyond what was read",
        ),
        ("The store holds an owner.", "'store' is a word of the system"),
        ("It is about 76 km long.", 'a length is "as drawn"'),
        ("It has seven sections.", "'seven' (7) is in nothing that was read"),
        ("It is section deadbeef.", "the code deadbeef is in nothing that was read"),
        ('The source says "gas flows east".', "a quotation is in nothing that was read"),
    ],
)
def test_what_was_not_read_or_goes_beyond_it_is_blocked(world, text, why):
    _, problems = said(world, text, "s02")
    assert any(why in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "Lines drawn touching do not prove the pipes joined.",
        "No source says when it was built.",
        "Nothing read says it is connected to another line.",
        "It cannot be told from the map whether it was laid in one go.",
        "A person decides: drawn lines touching don't prove they joined.",
    ],
)
def test_a_refused_word_the_sentence_denies_passes(world, text):
    # What the check asks for ("drawn touching do not prove pipes joined") is not refused.
    _, problems = said(world, text, "s02")
    assert not any("goes beyond what was read" in p for p in problems), problems


def test_a_value_only_proposed_must_be_said_as_proposed(world):
    _, problems = said(world, "It is owned by Sample Gas Co.", "s03")
    assert any("only proposed" in p for p in problems)
    _, problems = said(world, "Sample Gas Co. is proposed as its owner; nobody has decided.", "s03")
    assert problems == []


def test_unknown_is_not_said_of_a_fact_that_was_read(world):
    _, problems = said(world, "No owner is recorded for it.", "s02")
    assert any("an accepted owner was read" in p for p in problems)
    _, problems = said(world, "No owner is recorded for it.", "s01")
    assert problems == []


def test_todays_towns_are_said_as_todays(world):
    read_context = bound_tools(FakeStore(world).client())[1]
    towns = next(
        w["text"].split(": ")[-1].rstrip(".").split(", ")[0].split(" and ")[0]
        for w in read_context.func(world["codes"]["s01"])[1]["worked_out"]
        if "today's towns" in w["text"]
    )
    _, problems = said(world, f"It runs near {towns}.", "s01")
    assert any("today's" in p for p in problems)
    _, problems = said(world, f"It runs near today's {towns}.", "s01")
    assert problems == []


def test_a_value_from_the_persons_own_question_may_be_repeated(world):
    _, problems = said(
        world, "Nothing read says Acme Gas owned it.", "s01", words="Was it Acme Gas?"
    )
    assert problems == []


def test_a_label_or_an_ordinary_word_that_opens_a_sentence_is_not_a_name(world):
    _, problems = said(
        world,
        "It is the pipeline Example trunk line.\n\nKnown: Example Pipe Line Co. owns it.\n"
        "Sections: Together its 3 sections are about 195 km (121 miles) long as drawn. "
        "Section 2cf68921 is one of them.\nNot known: No source gives its operator.",
        pipeline="l01",
    )
    assert problems == []


def test_a_name_that_opens_a_sentence_is_still_checked(world):
    _, problems = said(world, "Standard Oil owns it.", "s02")
    assert any("'Standard'" in p for p in problems) and any("'Oil'" in p for p in problems)


@pytest.mark.parametrize(
    "text",
    [
        "I can't filter the map itself, but I can list sections by owner.",
        "I cannot select sections by owner.",
        "I am not able to colour the map.",
    ],
)
def test_saying_studio_cannot_filter_select_or_colour_is_sent_back(world, text):
    _, problems = said(world, text, "s02")
    assert any("never say it cannot" in p for p in problems)


def test_saying_what_cannot_be_told_is_not_taken_for_it(world):
    _, problems = said(world, "No source names its operator, so I cannot tell who ran it.", "s02")
    assert not any("never say it cannot" in p for p in problems)


def test_a_refused_word_inside_a_quotation_that_was_read_passes(world):
    _, problems = said(
        world,
        "Example Pipe Line Co. owns it, as of March 1932. Example Gazette, vol. 32 no. 3, "
        'p. 41 says: "The Example Pipe Line Co. has completed its line to Sampletown."',
        "s02",
    )
    assert not any("goes beyond what was read" in p for p in problems), problems


def test_a_refused_word_outside_the_quotation_is_still_blocked(world):
    _, problems = said(
        world,
        "It was built by Example Pipe Line Co.: the source says "
        '"The Example Pipe Line Co. has completed its line to Sampletown."',
        "s02",
    )
    assert any("'built' goes beyond what was read" in p for p in problems), problems
    assert not any("'completed'" in p for p in problems), problems


def test_a_refused_word_in_a_quotation_that_was_not_read_is_still_blocked(world):
    _, problems = said(world, 'The source says "the line was completed in 1931".', "s02")
    assert any("a quotation is in nothing that was read" in p for p in problems), problems


def test_an_ordinary_word_that_opens_a_sentence_after_a_quotation_is_not_a_name(world):
    _, problems = said(
        world,
        "The pipeline it is part of, Example trunk line, is owned by Example Pipe Line Co., "
        "according to Example Gazette, vol. 32 no. 3, p. 40: "
        '"The Example trunk line is owned by the Example Pipe Line Co.." '
        "That is the pipeline's owner.",
        pipeline="l01",
    )
    assert not any("the name" in p for p in problems), problems


def test_a_name_that_opens_a_sentence_after_a_quotation_is_still_checked(world):
    _, problems = said(
        world,
        'Example Gazette, vol. 32 no. 3, p. 40 says: "The Example trunk line is owned by '
        'the Example Pipe Line Co.." Standard Oil ran it.',
        pipeline="l01",
    )
    assert any("'Standard'" in p for p in problems), problems


def test_a_denial_that_lists_several_things_reaches_the_last_of_them(world):
    _, problems = said(
        world,
        "Not known: No source gives its name, its operator, when it ended or when it was built.",
        "s02",
    )
    assert not any("goes beyond what was read" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "No source names its owner, though it was built in 1932.",
        "No source names its owner, yet it was built in 1932.",
        "No source names its operator but it was built in 1932.",
        "No source names its owner, while the line drawn west of it is joined to it.",
    ],
)
def test_a_denial_reaches_no_further_than_its_own_clause(world, text):
    _, problems = said(world, text, "s02")
    assert any("goes beyond what was read" in p for p in problems), problems


@pytest.mark.parametrize(
    "opening", ["Second", "Third", "Fourth", "Fifth", "Next", "Last", "Lastly", "Finally"]
)
def test_a_word_that_counts_the_steps_of_an_answer_is_not_a_name(world, opening):
    _, problems = said(
        world, f"First, it is drawn as a line. {opening}, it is part of a pipeline.", "s02"
    )
    assert not [p for p in problems if f"'{opening}'" in p]


def test_very_opening_a_sentence_is_not_a_name(world):
    _, problems = said(world, "It is drawn as a line. Very little is known of it.", "s02")
    assert not [p for p in problems if "'Very'" in p]


def test_a_name_after_a_word_that_counts_the_steps_is_still_checked(world):
    _, problems = said(world, "Second, Standard Oil owns it.", "s02")
    assert any("'Standard'" in p for p in problems)


def test_a_value_said_of_the_section_it_was_read_of_passes(world):
    _, problems = said(
        world,
        "Sampletown lateral is owned by Example Pipe Line Co. and section 013441e4 is owned "
        "by Invented Natural Gas Corp.",
        "s02",
        "s10",
        words="Who owns these?",
    )
    assert problems == []


@pytest.mark.parametrize(
    "text",
    [
        (
            "Sampletown lateral is owned by Invented Natural Gas Corp. and section 013441e4 is "
            "owned by Example Pipe Line Co."
        ),
        (
            "Invented Natural Gas Corp. owns Sampletown lateral, and Example Pipe Line Co. owns "
            "section 013441e4."
        ),
        "Sampletown lateral: owned by Invented Natural Gas Corp.",
        "Example Pipe Line Co. owns Sampletown lateral and section 013441e4.",
    ],
)
def test_a_value_said_of_another_section_is_blocked(world, text):
    _, problems = said(world, text, "s02", "s10", words="Who owns these?")
    assert any("was read of something else" in p for p in problems), problems


def test_a_size_read_of_another_section_is_blocked(world):
    _, problems = said(
        world, "Sampletown lateral has a diameter of 16 in.", "s02", "s07", words="Compare them"
    )
    assert any("16 in was read of something else" in p for p in problems), problems


def test_an_owner_said_as_the_operator_is_blocked(world):
    _, problems = said(world, "It is operated by Example Pipe Line Co.", "s02")
    assert any("read as the owner, not the operator" in p for p in problems), problems


def test_a_value_that_is_denied_of_a_section_passes(world):
    _, problems = said(
        world,
        "Sampletown lateral is not owned by Invented Natural Gas Corp.",
        "s02",
        "s10",
        words="Who owns these?",
    )
    assert problems == []


def test_a_section_may_be_told_its_pipelines_owner(world):
    _, problems = said(
        world, "Section 2cf68921 is owned by Example Pipe Line Co.", "s01", pipeline="l01"
    )
    assert not any("was read of something else" in p for p in problems), problems


def test_values_that_were_only_in_the_question_are_not_an_answer(world):
    _, problems = said(
        world,
        "Yes, it is the 24 in line of Sample Fuel Co. from 1931.",
        "s02",
        words="Is this the 24 in line that Sample Fuel Co. ran in 1931?",
    )
    for echoed in ("24", "Fuel", "1931"):
        assert any(f"{echoed} is only in the person's question" in p for p in problems), problems


def test_a_greeting_given_back_is_not_a_value_from_the_question(world):
    _, problems = said(
        world, "Hi. It has a diameter of 20 in.", "s02", words="Hi, what size is it?"
    )
    assert problems == []


def test_the_digits_of_a_code_are_not_a_number_that_was_read(world):
    _, problems = said(world, "It is about 68921 km long as drawn.", pipeline="l01")
    assert any("the number 68921 is in nothing that was read" in p for p in problems), problems


def test_a_number_read_as_something_else_is_not_a_size(world):
    _, problems = said(world, "It has a diameter of 41 in.", "s02")
    assert any("the size 41 in is in nothing that was read" in p for p in problems), problems
