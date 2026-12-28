import pytest

from src.cite.agent_limits import JOURNAL_QUERIES
from src.cite.graph import graph
from tests.cite.corpus_support import (
    COMPANY,
    COUNTY,
    LATER_DOC,
    LAYING,
    PASSAGES,
    SPRING_DOC,
    WINTER_DOC,
    Journal,
    corpus_context,
    page_of,
)
from tests.cite.support import scripted

LAYING_PAGE = page_of(SPRING_DOC, 0)
COMPANY_PAGE = page_of(SPRING_DOC, 1)
DIRECTORY_PAGE = page_of(WINTER_DOC, 0)
SURNAME_PAGE = page_of(WINTER_DOC, 1)
COUNTY_PAGE = page_of(WINTER_DOC, 2)
LATE_PAGE = page_of(LATER_DOC, 0)
BRANTLEY = {"attribute": "Ownership", "value": "Brantley"}


def section(**overrides) -> dict:
    return {
        "pipe_id": "P4",
        "section_id": "S4",
        "places": ["Pell Creek", "Orrin"],
        "place_facts": [
            {"name": "Pell Creek", "metres": 300, "role": "end", "state": "OK"},
            {"name": "Orrin", "metres": 900, "role": "end", "state": "OK"},
        ],
        "observations": [{"year": 1950}],
        "line_type": "natural gas",
        "search_window": {"from": 1947, "to": 1950},
        "attributes": ["Ownership"],
        **overrides,
    }


def journal(*without: str) -> Journal:
    return Journal(*(p for p in PASSAGES if p[3] not in without))


@pytest.fixture
def run(tmp_path):
    def _run(model, corpus, raw=None):
        ctx = corpus_context(model, corpus, tmp_path, web_search=False)
        out = graph.invoke({"section": raw or section()}, context=ctx)
        return out["result"], out

    return _run


def replies(out):
    return [m.content for m in out["messages"] if m.type == "tool"]


def model_calls(out):
    return [m for m in out.get("messages", []) if m.type == "ai"]


def search(*together, **more):
    return ("search_journals", {"together": [list(group) for group in together], **more})


def test_two_towns_in_one_passage_come_first_and_a_town_alone_is_not_listed(run):
    result, _ = run(scripted("Done."), journal())
    corpus = result["searched"][0]
    assert [p["url"] for p in corpus["page_leads"]] == [
        LAYING_PAGE,
        COUNTY_PAGE,
        LATE_PAGE,
    ]
    assert corpus["strength"] == "strong" and corpus["empty"] is None
    assert [(q["step"], q["by"], q["passages"]) for q in corpus["asked"]] == [
        ("two_towns", "code", 1),
        ("town_and_line", "code", 1),
        ("town_and_fact", "code", 0),
        ("wider_years", "code", 2),
        ("town_alone", "code", 4),
    ]
    assert corpus["passages"] == 2


def test_a_town_with_a_word_for_a_line_is_asked_when_no_passage_holds_two_towns(run):
    result, _ = run(scripted("Done."), journal(LAYING))
    corpus = result["searched"][0]
    assert [p["url"] for p in corpus["page_leads"]] == [COUNTY_PAGE, LATE_PAGE]
    assert corpus["strength"] == "strong"


def test_the_years_are_widened_when_few_pages_are_found_before_a_town_alone_is_settled_for(run):
    result, _ = run(scripted("Done."), journal(LAYING, COUNTY))
    corpus = result["searched"][0]
    assert [q["step"] for q in corpus["asked"]] == [
        "two_towns",
        "town_and_line",
        "town_and_fact",
        "wider_years",
        "town_alone",
    ]
    assert corpus["asked"][3]["years"] == [1942, 1955]
    assert [p["url"] for p in corpus["page_leads"]] == [page_of(LATER_DOC, 0)]
    assert corpus["strength"] == "strong"


def test_pages_found_only_by_a_town_alone_are_listed_as_weak(run):
    result, _ = run(scripted("Done."), journal(LAYING, COUNTY, PASSAGES[5][3]))
    corpus = result["searched"][0]
    assert [p["url"] for p in corpus["page_leads"]] == [DIRECTORY_PAGE, SURNAME_PAGE]
    assert corpus["strength"] == "weak"


def test_one_town_has_no_pair_to_ask_for(run):
    result, _ = run(scripted("Done."), journal(), section(places=["Pell Creek"], place_facts=[]))
    assert [q["step"] for q in result["searched"][0]["asked"]] == [
        "town_and_line",
        "town_and_fact",
        "wider_years",
        "town_alone",
    ]


def test_nothing_found_ends_the_search_before_the_model_and_says_the_towns_are_not_there(run):
    raw = section(places=["Nowhere Ford"], place_facts=[])
    result, out = run(scripted("never said"), journal(), raw)
    corpus = result["searched"][0]
    assert model_calls(out) == []
    assert (corpus["page_leads"], corpus["strength"], corpus["empty"]) == ([], None, "towns")
    assert result["status"] == "ok" and result["claims"] == []


def test_years_the_journals_hold_nothing_for_are_said_as_that(run):
    raw = section(search_window={"from": 1971, "to": 1975}, observations=[{"year": 1975}])
    result, out = run(scripted("never said"), journal(), raw)
    assert model_calls(out) == []
    assert result["searched"][0]["empty"] == "years"


def test_the_model_asks_for_a_company_it_read_and_may_open_the_page_found(run):
    model = scripted(
        [("read_page", {"url": COMPANY_PAGE})],
        [("read_page", {"url": LAYING_PAGE})],
        [search(["Kestrel Gas Co."])],
        [("read_page", {"url": COMPANY_PAGE})],
        "Done.",
    )
    result, out = run(model, journal())
    refused, _, found, read = replies(out)
    assert refused.startswith("Not read:")
    assert found.startswith("2 passages on 2 pages; 1 not listed before.")
    assert COMPANY_PAGE in found and COMPANY in found and LAYING_PAGE not in found
    assert COMPANY in read
    corpus = result["searched"][0]
    assert [p["url"] for p in corpus["page_leads"]] == [
        LAYING_PAGE,
        COUNTY_PAGE,
        LATE_PAGE,
        COMPANY_PAGE,
    ]
    assert [p["opened"] for p in corpus["page_leads"]] == [True, False, False, True]
    asked = corpus["asked"][-1]
    assert (asked["by"], asked["step"], asked["together"]) == ("model", None, [["Kestrel Gas Co."]])
    assert (asked["years"], asked["passages"], asked["pages"]) == ([1947, 1950], 2, 2)
    assert result["limits"]["journal_queries"] == {"used": 1, "allowed": JOURNAL_QUERIES}


def test_a_phrase_to_leave_out_drops_the_other_states_county(run):
    model = scripted([search(["Orrin"], ["pipe line"], without=["Texas"])], "Done.")
    corpus = journal()
    _, out = run(model, corpus)
    assert replies(out)[0].startswith("0 passages on 0 pages; 0 not listed before.")
    assert corpus.asked[-1]["query"]["bool"]["must_not"] == [{"phrase": "Texas"}]


def test_a_state_of_the_sections_towns_may_be_asked_for(run):
    model = scripted([search(["Orrin"], ["Oklahoma", "Okla."])], "Done.")
    _, out = run(model, journal())
    assert replies(out)[0].startswith("0 passages")


@pytest.mark.parametrize(
    ("call", "said"),
    [
        (search(["Brantley Pipe Line Co."]), "'Brantley Pipe Line Co.' is in nothing"),
        (search(["Orrin"], from_year=1930), "the years must lie within 1942 to 1955"),
        (search(["Orrin"], from_year=1950, to_year=1948), "the years must lie within"),
        (search([" "]), "give at least one phrase"),
        (search(["Orrin"] * 1, ["pipe line"] * 1, without=[f"w{n}" for n in range(60)]), "at most"),
    ],
)
def test_a_query_code_cannot_stand_behind_is_not_asked(run, call, said):
    corpus = journal()
    result, out = run(scripted([call], "Done."), corpus)
    assert replies(out)[0].startswith("Not asked:") and said in replies(out)[0]
    assert all(q["by"] == "code" for q in result["searched"][0]["asked"])
    assert result["limits"]["journal_queries"]["used"] == 0


def test_a_refused_word_is_still_unread_when_it_is_asked_for_again(run):
    again = [search(["Brantley"])]
    result, out = run(scripted(again, again, "Done."), journal())
    assert all("is in nothing you were given" in reply for reply in replies(out))
    assert result["limits"]["journal_queries"]["used"] == 0


def test_a_word_only_looked_for_on_a_page_is_not_one_the_page_gave(run):
    model = scripted(
        [("read_page", {"url": LAYING_PAGE, "find": ["Brantley"]})],
        [("propose_claim", {"url": LAYING_PAGE, "quote": "Brantley", "claims": [BRANTLEY]})],
        [("mark_unknown", {"attribute": "Ownership", "note": "Brantley was not there."})],
        [search(["Brantley"])],
        "Done.",
    )
    _, out = run(model, journal())
    assert "is in nothing you were given" in replies(out)[-1]


def test_a_company_in_the_words_of_a_page_lead_may_be_asked_for(run):
    model = scripted([search(["Pell Creek"], ["12-in. line"])], [search(["Kestrel"])], "Done.")
    _, out = run(model, journal())
    assert not replies(out)[-1].startswith("Not asked")


def test_leads_are_not_called_weak_once_the_model_found_other_pages(run):
    model = scripted([search(["Dunmore Supply Co."])], [search(["Harlan Tool Co."])], "Done.")
    result, _ = run(model, journal(LAYING, COUNTY, PASSAGES[5][3], COMPANY))
    assert result["searched"][0]["strength"] == "weak"
    model = scripted(
        [("read_page", {"url": LATE_PAGE})], [search(["gas line"], to_year=1955)], "Done."
    )
    result, _ = run(model, journal(LAYING, COUNTY), section(places=["Wessex"], place_facts=[]))
    assert result["searched"][0]["strength"] is None


def test_the_years_may_be_widened_by_the_model_up_to_five_either_side(run):
    model = scripted([search(["Pell Creek"], ["gas line"], to_year=1955)], "Done.")
    result, out = run(model, journal())
    assert replies(out)[0].startswith("1 passages on 1 pages; 0 not listed before.")
    assert result["searched"][0]["asked"][-1]["years"] == [1947, 1955]


def test_a_search_may_ask_the_journals_only_so_many_times(run):
    calls = [[search(["Orrin"], ["pipe line"])] for _ in range(JOURNAL_QUERIES + 1)]
    result, out = run(scripted(*calls, "Done."), journal())
    assert result["limits"]["journal_queries"]["used"] == JOURNAL_QUERIES
    assert "limit" in replies(out)[-1].lower()


def test_a_town_gets_its_state_and_the_model_is_told_when_the_leads_are_weak(run):
    _, out = run(scripted("Done."), journal(LAYING, COUNTY, PASSAGES[5][3]))
    start = out["messages"][0].content
    assert "Pell Creek, OK, Orrin, OK" in start
    assert "these leads are weak" in start
    assert "one of its towns alone, 1947-1950: 2 passages on 2 pages" in start


def test_the_quote_of_a_page_the_model_found_is_cited_as_a_page_of_the_journals(run):
    model = scripted(
        [search(["Kestrel Gas Co."])],
        [
            (
                "propose_claim",
                {
                    "url": COMPANY_PAGE,
                    "quote": COMPANY,
                    "claims": [{"attribute": "Ownership", "value": "Kestrel Gas Co."}],
                },
            )
        ],
        "Done.",
    )
    result, _ = run(model, journal())
    assert [c["in_journals"] for c in result["citations"]] == [True]


def test_the_model_may_ask_with_the_words_of_a_fact_it_looks_for(run):
    model = scripted([search(["Orrin"], ["owned by", "built by"])], "Done.")
    _, out = run(model, journal())
    assert replies(out)[0].startswith("0 passages")
