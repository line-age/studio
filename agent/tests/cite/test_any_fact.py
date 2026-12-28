from unittest.mock import patch

import pytest

from src.cite import prompts, verifier
from src.cite.graph import graph
from src.cite.output import _place
from src.cite.schemas import ATTRIBUTES, ClaimIn, Fact, SearchStep, Section
from src.cite.sources.base import Doc, Word
from src.cite.terms import load_section, search_terms
from src.cite.verifier import Rejected, Text, split_words
from tests.cite.support import VOCAB, context, scripted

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


def test_each_fact_asked_for_brings_the_words_a_page_writes_beside_it():
    operator = OPERATOR.model_copy(update={"beside": ["operated by"]})
    raw = {
        **SECTION,
        "attributes": ["Size", "operator", "voltage", "stage", "lanes"],
        "facts": [f.model_dump() for f in (operator, VOLTAGE, STAGE, LANES)],
    }
    words = search_terms(load_section(raw, VOCAB), VOCAB).fact_words
    assert "inch" in words["Size"]
    assert words["operator"] == ["operated by"]
    assert words["voltage"] == ["kv.", "kilovolts"]
    assert words["stage"] == ["under repair", "closed"]
    assert "lanes" not in words


NAMES_THE_LINE = "The Example Gas Co. has begun work on its line from the field to Sampleton."
SIZE_ALONE = "The pipe throughout is 16-inch in diameter and is welded at every joint."


def article(words_between: int) -> Doc:
    paragraphs = [NAMES_THE_LINE, "filler " * words_between, SIZE_ALONE]
    return Doc(
        url="https://example.test/page/n1",
        source="example.test",
        source_name="Example Gas Journal",
        title="Example Gas Journal",
        year=1930,
        words=[
            Word(text=w, paragraph=p) for p, text in enumerate(paragraphs) for w in text.split()
        ],
    )


def size_of(page: Doc, line_quote: str = "") -> verifier.Verification:
    terms = search_terms(load_section(SECTION, VOCAB), VOCAB)
    claims = [ClaimIn(attribute="Size", value="16-inch")]
    return verifier.check(page, SIZE_ALONE, claims, terms, VOCAB, line_quote=line_quote)


def test_a_size_in_another_paragraph_is_tied_by_the_sentence_that_names_the_line():
    alone, tied = size_of(article(300)), size_of(article(300), NAMES_THE_LINE)
    assert alone.place_found_in is None
    assert alone.accepted[0].flags == ["location_unconfirmed"]
    assert tied.place_found_in == "sentence that names the line"
    assert tied.accepted[0].flags == []
    assert "Sampleton" in tied.context and "16-inch" in tied.context


def test_a_sentence_from_another_article_ties_nothing():
    with pytest.raises(Rejected, match="too far"):
        size_of(article(900), NAMES_THE_LINE)


def test_the_sentence_that_names_the_line_must_be_on_the_page():
    with pytest.raises(Rejected, match="not on"):
        size_of(article(300), "The Other Gas Co. has begun work on its line to Sampleton Heights.")


def test_the_sentence_that_names_the_line_never_proves_the_value():
    terms = search_terms(load_section(SECTION, VOCAB), VOCAB)
    claims = [ClaimIn(attribute="Ownership", value="Example Gas Co.")]
    checked = verifier.check(
        article(300), SIZE_ALONE, claims, terms, VOCAB, line_quote=NAMES_THE_LINE
    )
    assert checked.accepted == [] and len(checked.rejected) == 1


def test_the_sentence_that_names_the_line_does_not_hide_that_the_quote_is_on_another():
    line = [[(-96.3, 38.43), (-96.4, 38.55), (-96.49, 38.66)]]
    ours = "The Example Gas Co. is laying a line from Emporia to Council Grove this month."
    other = "The Example Oil Co. has finished a 20-inch line from Tulsa to Oklahoma City."
    page = article(300).model_copy(
        update={
            "words": [
                Word(text=w, paragraph=p) for p, t in enumerate((ours, other)) for w in t.split()
            ]
        }
    )
    claims = [ClaimIn(attribute="Size", value="20-inch")]
    raw = {
        **SECTION,
        "places": ["Emporia"],
        "attributes": ["Size"],
        "facts": [],
        "line": line,
        "place_facts": [{"name": "Emporia", "metres": 0, "role": "end"}],
    }
    quote = {"url": page.url, "quote": other, "claims": [c.model_dump() for c in claims]}
    ctx = context(scripted([("propose_claim", {**quote, "line_quote": ours})], "Done."))
    with patch.object(ctx.source, "get", return_value=page):
        [claim] = graph.invoke({"section": raw}, context=ctx)["result"]["claims"]
    assert claim["kind"] == "lead" and "other_line" in claim["flags"]
