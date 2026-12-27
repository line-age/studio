"""An answer in the model's own words (prose.py): free in how it is said, held to what
the tools returned in what it says. On the invented world."""

import pytest

from evals.world import FakeStore, load_world
from src.answer import prose
from src.answer.binding import misplaced
from src.answer.grounding import problems_of, reads_from
from src.answer.render import BY_HAND, Read, render, short_id, value_words
from src.answer.schemas import Draft
from src.answer.unknowns import held_but_said_unknown
from src.worked_out.network import pipelines_fact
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


@pytest.mark.parametrize("cut", [False, True])
def test_a_zero_pipeline_count_supports_only_its_complete_network_scope(cut):
    count = pipelines_fact([], None, None, cut, lambda: "W1")
    read = reads_from([{"worked_out": [count.model_dump()]}])
    read.words = "Are there any pipelines in Arkansas or elsewhere in the network?"
    claim = "There are no pipelines in the network."
    if cut:
        assert any("absence of lines" in problem for problem in prose.problems(claim, read))
    else:
        assert prose.problems(claim, read) == []
    assert any(
        "absence of lines" in problem
        for problem in prose.problems("There are no pipelines drawn in Arkansas.", read)
    )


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


def test_a_check_reads_each_claims_words_a_fixed_number_of_times(monkeypatch):
    def reads(sections):
        read = Read()
        for n in range(sections):
            claim = {
                "id": f"c{n}",
                "attribute_key": "owner",
                "status": "accepted",
                "value_text": "Example Gas Co.",
                "citations": [],
            }
            read.feature({"id": f"f{n}", "kind": "section", "label": None, "claims": [claim]})
        count = 0

        def counted(claim):
            nonlocal count
            count += 1
            return value_words(claim)

        monkeypatch.setattr(prose, "value_words", counted)
        prose.problems("Example Gas Co. owns them.", read)
        return count

    assert reads(40) == 2 * reads(20)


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
    for echoed in ("24 in", "Sample Fuel Co", "1931"):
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


@pytest.mark.parametrize(
    "text",
    [
        "Sampletown lateral is 20 in, while its neighbour is 16 in.",
        "Sampletown lateral has a diameter of 20 in and the section drawn touching it has 16 in.",
        "Sampletown lateral runs beside a line owned by Invented Natural Gas Corp.",
        "Sampletown lateral, drawn touching {other}, is owned by Example Pipe Line Co.",
        "Sampletown lateral, which ends at {other}, has a diameter of 20 in.",
        "Sampletown lateral is wider than {other}, at 20 in.",
        "Sampletown lateral is wider than {other}, 20 in against 16 in.",
        "Next to Sampletown lateral is Invented Natural Gas Corp.'s {other}, at 16 in.",
        "Example Pipe Line Co. owns Sampletown lateral (20 in), which is drawn touching {other}.",
        "Between Sampletown lateral and {other}, Example Pipe Line Co. owns the first.",
        "Sampletown lateral is owned by Example Pipe Line Co., and the other by Invented Natural Gas Corp.",
        "Sampletown lateral is owned by Example Pipe Line Co. and Invented Natural Gas Corp. owns {other}.",
        "Example Pipe Line Co. owns Sampletown lateral and {other} is owned by Invented Natural Gas Corp.",
        "Sampletown lateral and {other} are owned by Example Pipe Line Co. and Invented Natural Gas Corp.",
        "The owner of {other} is Invented Natural Gas Corp.",
    ],
)
def test_a_value_beside_another_sections_name_is_not_said_of_it(world, text):
    read = _two_read(world)
    problems = misplaced(text.format(other="Mockville loop"), read)
    assert problems == []


@pytest.mark.parametrize(
    "text",
    [
        "The owner of Sampletown lateral is Invented Natural Gas Corp.",
        "Sampletown lateral's owner is Invented Natural Gas Corp.",
        "Invented Natural Gas Corp. is the owner of Sampletown lateral.",
        "Sampletown lateral is owned by Invented Natural Gas Corp., but no source names its operator.",
        "Sampletown lateral is a 16-inch line.",
        "Sampletown lateral has a diameter of 16 inches.",
        "Sampletown lateral (16 in) is drawn in Oklahoma.",
        (
            "Mockville loop is owned by Invented Natural Gas Corp. and Sampletown lateral by "
            "Invented Natural Gas Corp."
        ),
    ],
)
def test_a_value_plainly_said_of_the_wrong_section_is_blocked(world, text):
    problems = misplaced(text, _two_read(world))
    assert any("not of Sampletown lateral" in p for p in problems), problems


def _two_read(world):
    tools = bound_tools(FakeStore(world).client())
    ids = [world["codes"][c] for c in ("s02", "s10")]
    read = reads_from([tools[0].func(fid)[1] for fid in ids])
    read.features[ids[1]]["label"] = "Mockville loop"
    owner = next(c for c in read.claims.values() if c["feature_id"] == ids[1])
    read.claims["size"] = {
        **owner,
        "id": "size",
        "attribute_key": "diameter",
        "value_text": None,
        "value_num": 16.0,
        "value_unit": "in",
    }
    read.asked_about = ids
    return read


@pytest.mark.parametrize(
    ("text", "refused"),
    [
        ("It is owned by Invented Natural Gas Corp.", True),
        ("The owner is Invented Natural Gas Corp.", True),
        ("It touches Mockville loop. It is owned by Invented Natural Gas Corp.", False),
        ("The section west of it is 16 in.", False),
        ("It touches a section owned by Invented Natural Gas Corp.", False),
        ("It is owned and operated by Example Pipe Line Co.", True),
        ("It is run by Example Pipe Line Co.", True),
        ("It is owned by Example Pipe Line Co. on its own.", False),
    ],
)
def test_it_is_the_one_asked_about_until_another_is_named(world, text, refused):
    read = _two_read(world)
    read.asked_about = [world["codes"]["s02"]]
    assert bool(misplaced(text, read)) is refused, misplaced(text, read)


def test_a_number_with_no_unit_is_bound_only_beside_its_fact(world):
    read = _two_read(world)
    for feature in read.features.values():
        feature["network"] = "road"
    for claim in read.claims.values():
        if claim["id"] == "size":
            claim.update(attribute_key="lanes", value_num=4.0, value_unit=None)
    assert misplaced("Sampletown lateral is 4 km long as drawn.", read) == []
    assert misplaced("Sampletown lateral has 4 lanes.", read)
    assert misplaced("Mockville loop has 4 lanes.", read) == []
    assert misplaced("Mockville loop has a gauge of 4.", read) == [
        "4 was read as the lanes, not the gauge"
    ]


def test_a_value_of_a_merged_trace_is_the_sections_and_its_pipelines(world):
    read = _two_read(world)
    whole, merged = (world["codes"][c] for c in ("s02", "s10"))
    read.scope = {whole: [merged]}
    assert misplaced("Sampletown lateral has a diameter of 16 in.", read) == []
    assert misplaced("Mockville loop has a diameter of 20 in.", read) == []


def test_two_sections_with_one_name_are_not_bound(world):
    read = _two_read(world)
    for feature in read.features.values():
        feature["label"] = "Mockville loop"
    assert misplaced("Mockville loop is owned by Example Pipe Line Co.", read) == []


def test_a_value_the_tools_told_beside_the_section_is_its_own(world):
    read = _two_read(world)
    read.worked["W1"] = {"handle": "W1", "text": "Sampletown lateral: 16 in", "values": {}}
    assert misplaced("Sampletown lateral is 16 in.", read) == []


@pytest.mark.parametrize(
    ("words", "text"),
    [
        ("Who owned it before 1940?", "Before 1940, its owner was Example Pipe Line Co."),
        ("Compare these 2 sections", "The 2 sections have different owners."),
        ("Is it a 24-inch line?", "It has a diameter of 20 in, not 24 in."),
        ("Is it 24 in?", "You asked whether it is 24 in; it is 20 in."),
        ('Is it 24"?', "No source gives 24 in."),
        ("Which are wider than 18 in?", "Sampletown lateral is wider than 18 in, at 20 in."),
        (
            "Does Acme Gas own it?",
            "No. Its owner is Example Pipe Line Co., rather than Acme Gas.",
        ),
        (
            "Does Acme Gas own it?",
            "I searched for Acme Gas and found only Example Pipe Line Co. as its owner.",
        ),
        ("Does Acme Gas own it?", "The sources don’t mention Acme Gas."),
        ("Does Acme Gas own it?", "Not known: Acme Gas as owner."),
        ("Is any in Texas?", "In Texas, only Sampletown lateral is 20 in."),
        ("What is the Diameter and the Owner?", "Diameter: 20 in"),
    ],
)
def test_the_question_may_be_repeated_where_it_is_not_stated_as_a_fact(world, words, text):
    _, problems = said(world, text, "s02", words=words)
    assert problems == []


@pytest.mark.parametrize(
    ("words", "text"),
    [
        ("Does Acme Gas own it?", "It is owned by Acme Gas, but no source names its operator."),
        ("Does Acme Gas own it?", "Yes, Acme Gas owns it."),
        ("Is it in Texas?", "Yes, it lies in Texas."),
        ("Is it a 24-inch line?", "Yes, it is a 24 in line."),
        ("Was it removed in 1931?", "Yes, it was removed in 1931."),
    ],
)
def test_the_question_given_back_as_a_fact_is_blocked(world, words, text):
    _, problems = said(world, text, "s02", words=words)
    assert any("only in the person's question" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "Its owner is not known.",
        "Its owner is unknown.",
        "No source gives its owner.",
        "No source says who owns it.",
        "No accepted source gives an owner for it.",
        "Nothing in the data says who owns it.",
        "It is not known who owns it.",
        "Who owns it is not known.",
        "The data does not say who owns it.",
        "No source gives its name, its operator or its owner.",
        "Not known: No source gives its operator or who owned it.",
        "No diameter is recorded for it.",
        "Its operator and its diameter are not known.",
    ],
)
def test_unknown_is_not_said_of_an_accepted_fact_however_it_is_put(world, text):
    _, problems = said(world, text, "s02")
    assert any("was read; it is not unknown" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "No source gives its operator.",
        "No source gives its operator, but Example Pipe Line Co. is its owner.",
        "Example Pipe Line Co. is its owner and its operator is not known.",
        "No source says who owned it before March 1932.",
        "No source gives another owner.",
        "No source names the owner of the section drawn touching it.",
        "No source gives an owner for its pipeline.",
        "No owner is proposed for it.",
        "Its operator is unknown, and its diameter is 20 in.",
    ],
)
def test_what_is_truly_unknown_may_be_said_beside_an_accepted_fact(world, text):
    _, problems = said(world, text, "s02")
    assert not any("it is not unknown" in p for p in problems), problems


def test_unknown_is_checked_of_the_section_named_when_several_are_asked_about(world):
    _, problems = said(world, "No source gives an owner for Sampletown lateral.", "s02", "s01")
    assert any("an accepted owner was read" in p for p in problems), problems
    _, problems = said(world, "No source gives an owner for section 2cf68921.", "s02", "s01")
    assert not any("it is not unknown" in p for p in problems), problems


def test_unknown_of_several_at_once_is_blocked_only_where_all_hold_it(world):
    _, problems = said(world, "No source gives an owner for either of them.", "s02", "s10")
    assert any("an accepted owner was read" in p for p in problems), problems
    _, problems = said(world, "One of the two has no known owner.", "s02", "s01")
    assert not any("it is not unknown" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "Not known: its owner, its operator and its name.",
        "Not known: name, owner and operator.",
        "Not known: its operator, the owner of Sampletown lateral.",
        "Owner: not known.",
        "Its owner isn't known.",
        "Its owner has not been recorded.",
        "No name, owner or operator is known.",
        "Neither its owner nor its operator is known.",
        "No journal gives its owner.",
        "No source gives either its owner or its operator.",
        "Sampletown lateral's owner is not known.",
        "First shown on the 1932 map, it has no known owner.",
        "Near today's towns, it has no known owner.",
        "It is drawn touching section 06a875ca and has no known owner.",
        "It is a section of pipeline with no known owner.",
        "It is a section whose owner is not known.",
        "No source gives an owner for this section.",
    ],
)
def test_every_plain_way_to_say_a_held_fact_is_unknown_is_caught(world, text):
    _, problems = said(world, text, "s02")
    assert any("an accepted owner was read" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "No source gives its operator and its owner is Example Pipe Line Co.",
        "No source gives its operator, only its owner, Example Pipe Line Co.",
        "No source gives its operator (its owner is Example Pipe Line Co.).",
        "No source gives its operator though its owner is known.",
        "No source gives more than its owner and diameter.",
        "No source names any owner but Example Pipe Line Co.",
        "No source says whether its owner also operated it.",
        "No source says when its owner acquired it.",
        "No source says its diameter changed.",
        "Whether its owner operated it is not known.",
        "Its owner's parent company is unknown.",
        "Its owner is Example Pipe Line Co., whose diameter is not known.",
        "No map shows its diameter; a journal gives it as 20 in.",
        "Its owner is not named on the map.",
        "No source says who owned it in the 1940s.",
        "Before March 1932, its owner is not known.",
        "Its original owner is not known.",
        "It is not true that no source gives its owner.",
        "No owner waits for review.",
        "11 sections have no known owner.",
        "The pipeline has no known owner.",
    ],
)
def test_a_true_sentence_that_only_mentions_a_held_fact_is_let_through(world, text):
    _, problems = said(world, text, "s02")
    assert not any("it is not unknown" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "Different: Sampletown lateral has an owner, section {other} has no known owner.",
        "Example Pipe Line Co. owns Sampletown lateral and the owner of section {other} is not known.",
        "No source gives an owner for section {other}, only for Sampletown lateral.",
        "Section {other}, drawn west of Sampletown lateral, has no known owner.",
        "Sampletown lateral is drawn touching section {other}, whose owner is not known.",
        "Not known: the operator of Sampletown lateral and the owner of section {other}.",
    ],
)
def test_unknown_said_of_one_section_is_not_read_of_the_other(world, text):
    other = short_id(world["codes"]["s01"])
    _, problems = said(world, text.format(other=other), "s02", "s01")
    assert not any("it is not unknown" in p for p in problems), problems


@pytest.mark.parametrize(
    ("text", "refused"),
    [
        ("No source gives an owner for its sections.", False),
        ("No source gives an owner for this section.", False),
        ("The pipeline has no known owner.", True),
    ],
)
def test_unknown_said_of_a_pipeline_is_not_read_of_its_sections(world, text, refused):
    _, problems = said(world, text, pipeline="l01")
    assert any("it is not unknown" in p for p in problems) is refused, problems


def _read_with(world, *codes):
    tools = bound_tools(FakeStore(world).client())
    read = reads_from([tools[0].func(world["codes"][c])[1] for c in codes])
    read.asked_about = [world["codes"][c] for c in codes]
    return read


@pytest.mark.parametrize("label", ["Sampletown No. 4 lateral", "Line 1932"])
def test_a_name_with_a_full_stop_or_a_year_is_still_one_name(world, label):
    read = _read_with(world, "s02", "s01")
    read.features[world["codes"]["s02"]]["label"] = label
    assert held_but_said_unknown(f"The owner of {label} is not known.", read) == ["owner"]


def test_a_name_inside_a_longer_name_is_not_that_section(world):
    read = _read_with(world, "s02", "s01")
    read.features[world["codes"]["s02"]]["label"] = "Mockville"
    read.features[world["codes"]["s01"]]["label"] = "Mockville loop"
    assert held_but_said_unknown("No source gives an owner for Mockville loop.", read) == []


def test_a_value_typed_by_hand_has_no_source_and_may_be_said_so(world):
    read = _read_with(world, "s02")
    for claim in read.claims.values():
        for citation in claim.get("citations", []):
            citation["source_title"] = BY_HAND
    assert held_but_said_unknown("No source gives its owner.", read) == []
    assert held_but_said_unknown("Its owner is not known.", read) == ["owner"]


@pytest.mark.parametrize(
    "text",
    [
        "Two facts are recorded:\n- Owner: Example Pipe Line Co.\n- Diameter: 20 in",
        "It has two facts recorded, its owner and its diameter.",
        "- Owner: Example Pipe Line Co., 1932-03",
        "Location: Oklahoma.",
        "Check the source: it names Example Pipe Line Co.",
    ],
)
def test_a_count_of_what_it_lists_a_date_as_recorded_and_a_plain_label_pass(world, text):
    _, problems = said(world, text, "s02")
    assert problems == []


@pytest.mark.parametrize(
    ("text", "why"),
    [
        ("Four facts are recorded:\n- Owner: Example Pipe Line Co.\n- Diameter: 20 in", "'four'"),
        ("Seven facts are recorded, its owner and its diameter.", "'seven'"),
        ("It has seven owners.\n- Owner: Example Pipe Line Co.", "'seven'"),
        ("- Owner: Example Pipe Line Co., 1932-04", "the number 04"),
        ("Check Standard for its owner.", "'Standard'"),
    ],
)
def test_a_wrong_count_date_or_name_is_still_blocked(world, text, why):
    _, problems = said(world, text, "s02")
    assert any(why in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "No source gives a pressure, so I can't colour the map by it.",
        "I can't colour the map by pressure.",
    ],
)
def test_no_colour_by_a_fact_the_network_does_not_have_may_be_said(world, text):
    _, problems = said(world, text, "s02", words="colour the map by pressure")
    assert not any("never say it cannot" in p for p in problems), problems


@pytest.mark.parametrize(
    "text",
    [
        "I can't colour the map by owner.",
        "No source gives a diameter, so I can't colour the map by it.",
        "I can't colour the map by temperature.",
    ],
)
def test_no_colour_by_a_fact_it_has_or_nobody_asked_for_is_still_refused(world, text):
    _, problems = said(world, text, "s02", words="colour the map by owner, diameter or pressure")
    assert any("never say it cannot" in p for p in problems), problems
