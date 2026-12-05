import pytest

from src.cite import verifier
from src.cite.schemas import ClaimIn, SearchTerms
from tests.cite.support import DEC_14, DEC_14_QUOTE, JUL_25, OCT_26, VOCAB

SANDOVAL = SearchTerms(
    line_type="crude oil",
    map_year=1941,
    places={"Sandoval": ["Sandoval"], "Patoka": ["Patoka"]},
    states={"IL": ["Illinois", "Ill."]},
    names=[],
)
ODESSA = SANDOVAL.model_copy(update={"places": {"Odessa": ["Odessa"]}, "states": {}})


def check(source, issue, leaf, quote, claims=(), terms=SANDOVAL):
    """`leaf` is kept in the calls to say where in the issue the passage is printed;
    the issue is read as one text."""
    page = source.get(issue)
    return verifier.check(page, quote, [ClaimIn(**c) for c in claims], terms, VOCAB)


def claim(attribute, value):
    return {"attribute": attribute, "value": value}


def test_dec_14_quote_verifies_three_claims(source):
    v = check(
        source,
        DEC_14,
        20,
        DEC_14_QUOTE,
        [
            claim("Size", "10-in."),
            claim("Ownership", "Illinois Pipe Line Co."),
            claim("YearConstructed", "1939"),
        ],
    )
    assert v.match.score == 100
    assert [c.normalized for c in v.accepted] == [
        {"inches": 10.0},
        {"owner": "illinois pipe line"},
        {"year": 1939, "basis": "issue_date"},
    ]
    assert v.rejected == []
    assert v.date_sense == "laying"
    assert v.place_found_in == "quote"


@pytest.mark.parametrize(
    ("quote", "reason"),
    [
        (DEC_14_QUOTE.replace("Sandoval", "Centralia"), "'centralia' is not on"),
        (DEC_14_QUOTE.replace("10-in.", "16-in."), "'16in' is not on"),
        (
            "A 10-in. line from Sandoval to Patoka was completed in 1937.",
            "quote not on",
        ),
        ("Sandoval to Patoka", "quote too short"),
        ("The Illinois Pipe Line Co. is laying ... to Patoka", "without ellipses"),
        (DEC_14_QUOTE.replace("is laying", "is not laying"), "'not' is not on"),
        (
            DEC_14_QUOTE.replace("its 12-in. line", "its 12-in. gas line"),
            "'gas' is not on",
        ),
        (DEC_14_QUOTE.replace(" will tie", " tie"), "leaves out 'will'"),
    ],
)
def test_quote_not_on_page_is_rejected(source, quote, reason):
    with pytest.raises(verifier.Rejected, match=reason):
        check(source, DEC_14, 20, quote)


@pytest.mark.parametrize(
    ("value_claim", "reason"),
    [
        (claim("Size", "8-in."), "diameter 8-in. is not stated"),
        (claim("YearConstructed", "1937"), "neither in the quote nor the issue year"),
        (claim("YearConstructed", "1939"), "after the map year (1938)"),
        (claim("Ownership", "Shell Oil Co."), "is not named in the quote"),
        (claim("LineType", "crude oil"), "does not say the line carries crude oil"),
    ],
)
def test_value_not_in_quote_is_rejected(source, value_claim, reason):
    terms = SANDOVAL.model_copy(update={"map_year": 1938})
    v = check(source, DEC_14, 20, DEC_14_QUOTE, [value_claim], terms)
    assert v.accepted == []
    [(_, why)] = v.rejected
    assert reason in why


def test_oct_26_quote_split_across_a_line_break_is_accepted(source):
    quote = (
        "trunk-line system consisted of 360 miles of three 8-in. lines "
        "from East St. Louis to Lima, Ohio"
    )
    v = check(source, OCT_26, 76, quote, [claim("Size", "8-in.")])
    assert v.match.score >= 90
    assert [c.normalized for c in v.accepted] == [{"inches": 8.0}]
    assert v.date_sense == "by"


def test_line_type_stated_in_quote_is_accepted(source):
    quote = (
        "long a holdout from purchasing Illinois crude, installed a spur line "
        "from its main artery to the Centralia field"
    )
    v = check(source, JUL_25, 12, quote, [claim("LineType", "crude oil")])
    assert [c.normalized for c in v.accepted] == [{"line_type": "crude oil"}]


def test_issue_year_needs_construction_wording(source):
    quote = (
        "It will increase its taking capacity from the Lake Centralia-Salem district."
    )
    v = check(source, DEC_14, 20, quote, [claim("YearConstructed", "1939")])
    [(_, why)] = v.rejected
    assert "does not say the line was built" in why


def test_quote_without_a_section_place_is_flagged(source):
    v = check(source, DEC_14, 20, DEC_14_QUOTE, [claim("Size", "10-in.")], ODESSA)
    assert v.place_found_in is None
    assert v.accepted[0].flags == ["location_unconfirmed"]


def test_a_state_alone_does_not_confirm_the_location(source):
    terms = ODESSA.model_copy(update={"states": {"IL": ["Illinois", "Ill."]}})
    v = check(source, DEC_14, 20, DEC_14_QUOTE, [claim("Size", "10-in.")], terms)
    assert v.place_found_in is None
    assert v.accepted[0].flags == ["location_unconfirmed"]


def test_place_in_the_paragraph_counts_when_the_quote_names_none(source):
    quote = (
        "It will increase its taking capacity from the Lake Centralia-Salem district."
    )
    v = check(source, DEC_14, 20, quote)
    assert v.place_found_in == "paragraph"
    assert "Sandoval" in v.places_matched


@pytest.mark.parametrize(
    ("text", "inches"),
    [
        ("a 10-in. line", {10.0}),
        ("45 miles of 10- in. line", {10.0}),
        ('a 10" line', {10.0}),
        ("a ten-inch line", {10.0}),
        ("a 10 3/4-in. line", {10.75}),
        ("8 in the field", set()),
    ],
)
def test_diameter_forms(text, inches):
    assert (
        verifier.diameters(verifier.Text(verifier.split_words(text)), VOCAB) == inches
    )


@pytest.mark.parametrize(
    ("text", "sense"),
    [
        ("The company has completed laying a 10-in. line", "completed"),
        ("is laying a 10-in. line, which is to be completed by February", "laying"),
        ("the line was placed in operation last week", "in_operation"),
        ("operates a 10-in. line", "by"),
    ],
)
def test_date_sense(text, sense):
    assert (
        verifier.date_sense(verifier.Text(verifier.split_words(text)), VOCAB) == sense
    )
