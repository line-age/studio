import pytest

from src.cite import prompts, verifier
from src.cite.output import _place
from src.cite.schemas import ATTRIBUTES, ClaimIn, Fact, SearchStep, Section
from src.cite.terms import load_section, search_terms
from src.cite.verifier import Rejected, Text, split_words
from tests.cite.support import VOCAB

OPERATOR = Fact(key="operator", kind="words", means="The company that ran the line.")
VOLTAGE = Fact(
    key="voltage", kind="number", means="Its voltage.", units={"kV": ["kv.", "kilovolts"]}
)
LANES = Fact(key="lanes", kind="number", means="How many lanes.")
STAGE = Fact(key="stage", kind="choice", means="Its stage.", choices=["under_repair", "closed"])
FACTS = [OPERATOR, VOLTAGE, LANES, STAGE]

SECTION = {
    "pipe_id": "P-1",
    "section_id": "S-1",
    "places": ["Sampleton"],
    "observations": [{"year": 1931}],
    "attributes": ["operator", "Ownership"],
    "facts": [OPERATOR.model_dump()],
}


def value(key, said, quote):
    claim = ClaimIn(attribute=key, value=said)
    return verifier.check_value(claim, Text(split_words(quote)), 1930, "by", 1931, VOCAB, FACTS)


@pytest.mark.parametrize(
    ("key", "said", "quote", "normalized"),
    [
        (
            "operator",
            "Example Gas Co.",
            "The line is operated by the Example Gas Company.",
            {"words": "example gas"},
        ),
        ("voltage", "138 kV", "A 138-kv. line to Sampleton", {"number": 138.0, "unit": "kV"}),
        ("voltage", "138 kilovolts", "carries 138 kV now", {"number": 138.0, "unit": "kV"}),
        ("lanes", "4", "a road of 4 lanes", {"number": 4.0}),
        ("lanes", "four", "a road of four lanes", {"number": 4.0}),
        ("stage", "Under repair", "the line is under repair", {"choice": "under_repair"}),
    ],
)
def test_a_value_the_quote_states_is_accepted_by_its_kind(key, said, quote, normalized):
    assert value(key, said, quote) == normalized


@pytest.mark.parametrize(
    ("key", "said", "quote", "why"),
    [
        ("operator", "Other Gas Co.", "operated by the Example Gas Company", "not named"),
        ("operator", ".", "operated by the Example Gas Company", "holds no words"),
        ("voltage", "138 kV", "a line of 138 miles", "not stated"),
        ("voltage", "138", "a 138 kV line", "needs a number with its unit: kV"),
        ("lanes", "many", "a road of 4 lanes", "cannot read a number"),
        ("lanes", "4", "a road of 14 lanes", "not stated"),
        ("stage", "sold", "the line was sold", "one of: under_repair, closed"),
        ("stage", "closed", "the line is under repair", "does not say closed"),
        ("colour", "red", "a red line", "unsupported attribute colour"),
    ],
)
def test_a_value_the_quote_does_not_state_is_rejected_with_the_reason(key, said, quote, why):
    with pytest.raises(Rejected, match=why):
        value(key, said, quote)


def test_an_attribute_with_no_rules_is_refused_before_the_search():
    with pytest.raises(Exception, match="no rules for the attribute colour"):
        load_section({**SECTION, "attributes": ["colour"]}, VOCAB)


def test_a_described_attribute_keeps_its_place_after_the_engines_own():
    section = load_section(SECTION, VOCAB)
    assert section.attributes == ["Ownership", "operator"]
    assert load_section(section, VOCAB).facts == [OPERATOR]
    assert "facts" not in section.model_dump()
    assert _place("operator") == len(ATTRIBUTES)


def test_the_model_and_the_reviewer_are_told_what_it_means():
    section = Section.model_validate(SECTION)
    corpus = SearchStep(step="corpus", ran=False, why_not="off")
    start = prompts.start_message(section, search_terms(section, VOCAB), corpus, [])
    assert "- operator: The company that ran the line. Give it as printed." in start
    asked = prompts.judge_input(section, "operator", "Example Gas Co.", "q", "c", "1930", "")
    assert "What operator means: The company that ran the line." in asked


@pytest.mark.parametrize(
    ("fact", "words"),
    [
        (VOLTAGE, "Its voltage. Give the number with its unit (kV), as printed."),
        (LANES, "How many lanes. Give the number, as printed."),
        (STAGE, "Its stage. Give one of: under_repair, closed."),
    ],
)
def test_each_kind_says_how_to_give_its_value(fact, words):
    assert prompts.fact_words(fact) == words
