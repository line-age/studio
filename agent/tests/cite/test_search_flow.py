"""What a search does and reports: the corpus place, the web step and its limits, pages
that cannot be read, findings and leads, and a search that could not run."""

from src.cite.agent_limits import MODEL_CALLS, PAGE_READS, WEB_SEARCHES
from src.cite.graph import graph
from tests.cite.support import (
    DEC_14,
    DEC_14_QUOTE,
    IA,
    context,
    scripted,
    section,
    web_search,
)

JAN_18 = IA + "sim_oil-gas-journal_1940-01-18_38_36"
JAN_18_QUOTE = (
    "A new station is being erected at Sandoval and 7 miles of 10-in. and 7% miles "
    "of 12-in. are being laid from Sandoval north to the main line."
)
READ = ("read_page", {"url": DEC_14, "find": ["Sandoval", "Patoka"]})
SIZE_10 = {"attribute": "Size", "value": "10-in."}


def propose(url, quote, *claims):
    return ("propose_claim", {"url": url, "quote": quote, "claims": list(claims)})


def run(model, raw_section=None, **kwargs):
    out = graph.invoke(
        {"section": raw_section or section()}, context=context(model), **kwargs
    )
    return out["result"], out


def replies(out):
    return [m.content for m in out["messages"] if m.type == "tool"]


def check(claim, name):
    return next(c for c in claim["checks"] if c["name"] == name)


def test_every_result_says_corpus_was_not_searched_and_why():
    result, _ = run(scripted("Done."))
    corpus, web = result["searched"]
    assert (corpus["step"], corpus["ran"]) == ("corpus", False)
    assert corpus["why_not"] == "not available yet"
    assert (web["step"], web["ran"], web["why_not"]) == (
        "web",
        False,
        "no search was made",
    )


def test_the_searched_list_names_the_words_the_sources_and_what_was_read():
    model = scripted(
        web_search(
            "Sandoval Patoka pipe line 1939",
            DEC_14,
            "https://www.loc.gov/item/sn1/",
            then=[READ],
        ),
        "Done.",
    )
    raw = section(search_window={"from": 1939, "to": 1940})
    result, _ = run(model, raw_section=raw)
    web = result["searched"][1]
    assert web["ran"] and web["queries"] == ["Sandoval Patoka pipe line 1939"]
    assert web["years"] == [1939, 1940] and web["pages_read"] == 1
    by_domain = {s["domain"]: s for s in web["sources"]}
    assert (
        by_domain["archive.org"]["results"],
        by_domain["archive.org"]["pages_read"],
    ) == (1, 1)
    assert (by_domain["loc.gov"]["results"], by_domain["loc.gov"]["pages_read"]) == (
        1,
        0,
    )
    assert len(web["sources"]) == 8  # every listed source is named, searched or not
    assert result["limits"]["web_searches"] == {"used": 1, "allowed": WEB_SEARCHES}
    assert result["limits"]["pages_read"] == {"used": 1, "allowed": PAGE_READS}
    assert result["limits"]["model_calls"]["allowed"] == MODEL_CALLS
    assert result["cost"]["web_searches"] == 1


def test_an_address_off_the_list_is_refused_and_reported_never_read():
    model = scripted(
        [("read_page", {"url": "https://en.wikipedia.org/wiki/Illinois_Pipe_Line"})],
        [
            propose(
                "https://en.wikipedia.org/wiki/Illinois_Pipe_Line",
                DEC_14_QUOTE,
                SIZE_10,
            )
        ],
        "Done.",
    )
    result, out = run(model)
    assert "not on the list of sources" in replies(out)[0]
    assert result["claims"] == [] and result["pages_read"] == []
    [missed] = result["not_read"]
    assert (missed["source"], "wikipedia" in missed["url"]) == ("", True)
    [attempt] = result["attempts"]
    assert attempt["stage"] == "source"


def test_a_listed_page_that_cannot_be_read_is_counted_against_its_source():
    model = scripted([("read_page", {"url": "https://www.loc.gov/item/sn1/"})], "Done.")
    result, out = run(model)
    assert replies(out)[0].startswith("Cannot be read")
    loc = next(s for s in result["searched"][1]["sources"] if s["domain"] == "loc.gov")
    assert loc["not_read"] == 1
    assert result["not_read"][0]["source"] == "loc.gov"


def test_a_long_document_is_shown_only_where_it_mentions_the_words_asked_for():
    model = scripted([("read_page", {"url": DEC_14})], [READ], "Done.")
    _, out = run(model)
    whole, found = replies(out)
    assert "Call read_page again with `find`" in whole
    assert "Sandoval to Patoka" in found and len(found.split()) < 2500


def test_a_search_that_could_not_run_fails_and_is_never_not_found():
    model = scripted(web_search("Sandoval Patoka", error="unavailable"), "Done.")
    result, _ = run(model)
    assert result["status"] == "failed"
    assert result["reason"] == "the web search could not run (unavailable)"
    assert result["unknowns"] == []
    web = result["searched"][1]
    assert (web["ran"], web["why_not"], web["errors"]) == (
        False,
        "the search failed",
        ["unavailable"],
    )


def test_one_failed_search_among_working_ones_is_reported_not_fatal():
    model = scripted(
        web_search("Sandoval Patoka", error="too_many_requests", n=1, then=[READ]),
        web_search("Sandoval Patoka pipe line", DEC_14, n=2, then=[READ]),
        "Done.",
    )
    result, _ = run(model)
    assert result["status"] == "ok"
    assert result["searched"][1]["errors"] == ["too_many_requests"]
    assert result["limits"]["web_searches"]["used"] == 2  # a failed search counts


def test_the_search_tool_is_withdrawn_when_the_searches_are_used_up():
    offered = []

    class Watching(type(scripted())):
        def _generate(self, messages, *args, **kwargs):
            return super()._generate(messages, *args, **kwargs)

        def bind_tools(self, tools, **kwargs):
            offered.append(
                [t["max_uses"] for t in tools if isinstance(t, dict)] or ["withdrawn"]
            )
            return self

    steps = [
        web_search(f"query {n}", DEC_14, n=n, then=[READ]) for n in range(WEB_SEARCHES)
    ]
    model = Watching(messages=iter([*steps, scripted("Done.").messages.__next__()]))
    result, _ = run(model)
    assert offered[0] == [WEB_SEARCHES] and offered[1] == [WEB_SEARCHES - 1]
    assert offered[-1] == ["withdrawn"]
    assert result["limits"]["web_searches"]["used"] == WEB_SEARCHES


def test_a_finding_carries_its_confidence_and_the_checks_behind_it():
    model = scripted([propose(DEC_14, DEC_14_QUOTE, SIZE_10)], "Done.")
    result, _ = run(model)
    [claim] = result["claims"]
    passed = {c["name"]: c["passed"] for c in claim["checks"]}
    assert passed == {
        "quote_on_page": True,
        "company_near": True,
        "town_near": True,
        "date_fits": True,
        "second_source": False,
    }
    assert (
        claim["confidence"] == 0.85 == round(sum(c["adds"] for c in claim["checks"]), 2)
    )
    assert claim["kind"] == "finding" and result["cutoff"] == 0.6
    assert "Illinois Pipe Line" in check(claim, "company_near")["note"]


def test_a_quote_with_nothing_tying_it_to_the_section_is_a_lead():
    # No name known, other towns, a window the document is outside of: only the quote
    # itself passes.
    raw = section(
        name=None,
        places=["Odessa", "Midland"],
        states=["TX"],
        search_window={"from": 1930, "to": 1931},
    )
    model = scripted([propose(DEC_14, DEC_14_QUOTE, SIZE_10)], "Done.")
    result, _ = run(model, raw_section=raw)
    [claim] = result["claims"]
    assert claim["confidence"] == 0.4 and claim["kind"] == "lead"
    assert check(claim, "company_near")["note"] == "no name is known for the section"
    assert "1930 to 1931" in check(claim, "date_fits")["note"]


def test_a_second_document_saying_the_same_raises_both():
    model = scripted(
        [propose(DEC_14, DEC_14_QUOTE, SIZE_10)],
        [propose(JAN_18, JAN_18_QUOTE, SIZE_10)],
        "Done.",
    )
    result, _ = run(model)
    first, second = result["claims"]
    assert (
        check(first, "second_source")["passed"]
        and check(second, "second_source")["passed"]
    )
    assert first["confidence"] == 1.0
    assert {c["document"] for c in result["citations"]} == {DEC_14, JAN_18}


def test_the_same_document_quoted_twice_is_not_a_second_source():
    other = "It will in- crease its taking capacity from the Lake Centralia- Salem district."
    model = scripted(
        [propose(DEC_14, DEC_14_QUOTE, SIZE_10)],
        [propose(DEC_14, DEC_14_QUOTE + " " + other, SIZE_10)],
        "Done.",
    )
    result, _ = run(model)
    assert len(result["claims"]) == 2
    assert not any(check(c, "second_source")["passed"] for c in result["claims"])


def test_documents_that_disagree_are_both_kept_and_both_marked():
    model = scripted(
        [propose(DEC_14, DEC_14_QUOTE, SIZE_10)],
        [propose(JAN_18, JAN_18_QUOTE, {"attribute": "Size", "value": "12-in."})],
        "Done.",
    )
    result, _ = run(model)
    ten, twelve = result["claims"]
    assert ten["flag_reasons"]["sources_disagree"] == "another document says 12-in."
    assert twelve["flag_reasons"]["sources_disagree"] == "another document says 10-in."
    assert not check(ten, "second_source")["passed"]


def test_the_start_message_names_the_sources_and_carries_no_candidate_pages():
    _, out = run(scripted("Done."))
    start = out["messages"][0].content
    assert "Internet Archive (archive.org)" in start
    assert "Library of Congress (loc.gov)" in start
    assert "Candidate pages" not in start
