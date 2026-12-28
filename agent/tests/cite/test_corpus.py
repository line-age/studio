"""Corpus first: the pages it lists, reading one of them, and what the result says."""

import dataclasses
import json
from contextlib import contextmanager
from types import SimpleNamespace

import httpx
import jsonschema
import pytest
from langsmith import tracing_context
from langsmith.utils import tracing_is_enabled

from src.cite.graph import graph
from src.cite.models import cite_session
from src.cite.scripts import run as script
from src.cite.sources.base import NotReadable, SourceUnavailable
from src.cite.sources.web import place_of
from src.config import ROOT
from tests.cite.corpus_support import (
    AUGUST_17,
    AUGUST_DOC,
    BOTH,
    CREWS,
    FAR_TOWN,
    HITS,
    IA,
    MARCH,
    MARCH_38,
    MARCH_39,
    MARCH_DOC,
    NAMED,
    NEXT_PAGE,
    OTHER,
    QUOTE,
    Corpus,
    answer,
    corpus_context,
    hit,
    snippet,
)
from tests.cite.support import judge_says, scripted, web_search

SIZE_16 = {"attribute": "Size", "value": "16-in."}
SCHEMA = json.loads((ROOT / "contract" / "cite-result.schema.json").read_text())


def section(**overrides) -> dict:
    return {
        "pipe_id": "P9",
        "section_id": "S9",
        "name": "Blue Harrow Pipe Line",
        "places": ["Velmoor"],
        "observations": [{"year": 1930}],
        "line_type": "natural gas",
        "search_window": {"from": 1928, "to": 1930},
        "attributes": ["Size"],
        **overrides,
    }


def propose(url, quote, *claims):
    return ("propose_claim", {"url": url, "quote": quote, "claims": list(claims)})


@pytest.fixture
def run(tmp_path):
    def _run(model, corpus, raw=None, **kwargs):
        ctx = corpus_context(model, corpus, tmp_path, **kwargs)
        out = graph.invoke({"section": raw or section()}, context=ctx)
        jsonschema.validate(out["result"], SCHEMA)
        assert out["result"]["schema_version"] == "0.4"
        return out["result"], out

    return _run


def replies(out):
    return [m.content for m in out["messages"] if m.type == "tool"]


def phrases(query):
    """Each group of the query, as the phrases any one of which must match."""
    return [[p["phrase"] for p in g["bool"]["should"]] for g in query["query"]["bool"]["must"]]


def test_a_page_corpus_lists_is_read_alone_and_cited_by_its_printed_page(run):
    model = scripted(
        [("read_page", {"url": MARCH_38})], [propose(MARCH_38, QUOTE, SIZE_16)], "Done."
    )
    result, out = run(model, Corpus(answer(*HITS)), web_search=False)
    start = out["messages"][0].content
    assert MARCH_38 in start and "p. 38" in start and "not evidence" in start
    [page] = replies(out)[:1]
    # That page only, whole although it is long, and nothing of the page after it.
    assert QUOTE in page and OTHER in page and page.count("Filler of no use.") == 500
    assert NEXT_PAGE not in page
    [claim] = result["claims"]
    assert (claim["value"], claim["kind"]) == ("16-in.", "finding")
    [citation] = result["citations"]
    assert citation["printed_page"] == "38"
    assert citation["url"] == MARCH_38
    assert citation["in_journals"]
    assert citation["document"] == IA + MARCH
    corpus, web = result["searched"]
    assert corpus["ran"] and corpus["pages_read"] == 1
    assert [p["url"] for p in corpus["page_leads"]] == [MARCH_38, AUGUST_17]
    assert (web["ran"], web["why_not"]) == (False, "web search is off for this run")


def test_two_searches_are_made_the_name_then_the_name_with_a_place(run):
    corpus = Corpus(answer(*HITS))
    run(scripted("Done."), corpus)
    named, both = corpus.asked
    assert [len(phrases(q)) for q in (named, both)] == [1, 2]
    assert {"Blue Harrow Pipe Line", "Blue Harrow Pipeline"} <= set(phrases(named)[0])
    assert phrases(both) == [phrases(named)[0], ["Velmoor"]]
    for query in corpus.asked:
        assert query["query"]["bool"]["filter"] == {
            "date": {"gte": "1928-01-01", "lte": "1930-12-31"}
        }
        assert (query["from"], query["size"]) == (0, 100)


def test_a_name_no_passage_holds_leaves_the_places_to_be_searched_strictest_first(run):
    corpus = Corpus(answer(), answer(*HITS))
    result, _ = run(scripted("Done."), corpus)
    named, with_a_line, *with_a_fact, wider, alone = (phrases(q) for q in corpus.asked)
    assert len(named) == 1
    assert with_a_line[0] == ["Velmoor"] and "pipe line" in with_a_line[1]
    assert all(asked[:2] == with_a_line for asked in with_a_fact) and wider == with_a_line
    assert alone == [["Velmoor"]]
    assert len(result["searched"][0]["page_leads"]) == 2


def test_with_no_places_only_the_name_is_searched_and_with_no_name_only_the_places(run):
    corpus = Corpus(answer(*HITS))
    run(scripted("Done."), corpus, section(places=[]))
    assert len(corpus.asked) == 1 and "Blue Harrow Pipe Line" in phrases(corpus.asked[0])[0]
    corpus = Corpus(answer(*HITS))
    run(scripted("Done."), corpus, section(name=None, places=["Velmoor", "Tarn Hollow"]))
    together, with_a_line, *_, alone = (phrases(q) for q in corpus.asked)
    assert together == [["Velmoor"], ["Tarn Hollow"]]
    assert with_a_line[0] == ["Velmoor", "Tarn Hollow"] and "gas line" in with_a_line[1]
    assert alone == [["Velmoor", "Tarn Hollow"]]


def test_a_page_that_also_speaks_of_the_fact_comes_before_one_that_only_names_a_town(run):
    text = "A pipe line near Velmoor."
    in_march, in_august = (
        hit(doc, leaf, None, snippet("Velmoor", text), snippet("pipe line", text))
        for doc, leaf in ((MARCH_DOC, 1), (AUGUST_DOC, 0))
    )
    corpus = Corpus(answer(in_march, in_august), answer(in_august), answer())
    raw = section(name=None, places=["Velmoor"], attributes=["Ownership"])
    result, _ = run(scripted("Done."), corpus, raw)
    assert "owned by" in phrases(corpus.asked[1])[2]
    leads = result["searched"][0]["page_leads"]
    assert [lead["url"] for lead in leads] == [AUGUST_17, MARCH_38]


def test_with_no_window_the_five_years_up_to_the_map_are_searched(run):
    corpus = Corpus(answer(*HITS))
    result, _ = run(scripted("Done."), corpus, section(search_window=None))
    assert corpus.asked[0]["query"]["bool"]["filter"]["date"] == {
        "gte": "1925-01-01",
        "lte": "1930-12-31",
    }
    assert result["searched"][0]["years"] == [1925, 1930]


def test_passages_are_merged_by_page_the_pages_with_name_and_place_first(run):
    only_name = hit(MARCH_DOC, 2, "39", score=20.0)
    corpus = Corpus(answer(only_name, *HITS), answer(*HITS))
    result, _ = run(scripted("Done."), corpus)
    leads = result["searched"][0]["page_leads"]
    assert [p["url"] for p in leads] == [MARCH_38, AUGUST_17, MARCH_39]
    assert leads[0] == {
        "title": "Example Gas Journal 1930-03-06: Vol 12 Iss 4",
        "date": "1930-03-06",
        "printed_page": "38",
        # The passages overlap: a text they share is given once.
        "snippets": [
            {
                "text": "The Blue Harrow Pipe Line Co.",
                "phrases": ["Blue Harrow Pipe Line"],
                "spans": [[4, 25]],
            },
            {"text": CREWS["text"], "phrases": ["Velmoor"], "spans": [[34, 41]]},
            {
                "text": "Work for the Blue Harrow Pipe Line is expected to continue until fall.",
                "phrases": ["Blue Harrow Pipe Line"],
                "spans": [[13, 34]],
            },
        ],
        "url": MARCH_38,
        "opened": False,
    }
    assert leads[1]["printed_page"] is None
    # One text matched by two phrases is one snippet, with both and where each stands.
    assert leads[1]["snippets"] == [
        {
            "text": BOTH,
            "phrases": ["Blue Harrow Pipe Line", "Velmoor"],
            "spans": [[4, 25], [55, 62]],
        }
    ]


def test_the_snippet_with_the_name_and_a_town_comes_first_on_its_page(run):
    both = [snippet("Blue Harrow Pipe Line", BOTH), snippet("Velmoor", BOTH)]
    result, _ = run(scripted("Done."), Corpus(answer(hit(MARCH_DOC, 1, "38", NAMED, CREWS, *both))))
    [lead] = result["searched"][0]["page_leads"]
    assert [s["text"] for s in lead["snippets"]] == [BOTH, NAMED["text"], CREWS["text"]]


def test_matches_that_overlap_are_marked_as_one(run):
    text = "The Blue Harrow Pipe Line Co. works near Velmoor."
    page = hit(
        MARCH_DOC,
        1,
        "38",
        snippet("Blue Harrow Pipe Line", text),
        snippet("Harrow Pipe Line Co.", text),
    )
    result, _ = run(scripted("Done."), Corpus(answer(page)))
    assert result["searched"][0]["page_leads"][0]["snippets"][0]["spans"] == [[4, 29]]


@pytest.mark.parametrize(
    ("raw", "answers", "passages"),
    [
        (section(), [answer(*HITS, total=463), answer(*HITS, total=15)], 463),
        (section(name=None), [answer(*HITS, total=9)], 9),
        (section(), [answer()], 0),
    ],
    ids=["the name alone, never a sum", "places only", "nothing matched"],
)
def test_the_passages_counted_are_the_broadest_searchs(run, raw, answers, passages):
    result, _ = run(scripted("Done."), Corpus(*answers), raw)
    assert result["searched"][0]["passages"] == passages


def test_the_pages_the_model_opened_are_marked(run):
    model = scripted([("read_page", {"url": AUGUST_17})], "Done.")
    result, _ = run(model, Corpus(answer(*HITS)), web_search=False)
    leads = result["searched"][0]["page_leads"]
    assert [(p["url"], p["opened"]) for p in leads] == [(MARCH_38, False), (AUGUST_17, True)]


@pytest.mark.parametrize(
    ("corpus", "events"),
    [
        (
            Corpus(answer(*HITS, total=463), answer(*HITS, total=15)),
            [{"passages": 463, "listed": 2, "strength": "strong", "empty": None}],
        ),
        (Corpus(503), []),
        (None, []),
    ],
    ids=["searched", "not reached", "not set up"],
)
def test_what_corpus_matched_is_told_once_while_the_search_runs(tmp_path, corpus, events):
    ctx = corpus_context(scripted("Done."), corpus, tmp_path)
    sent = list(graph.stream({"section": section()}, context=ctx, stream_mode="custom"))
    assert [e["journals"] for e in sent if "journals" in e] == events


def test_at_most_ten_pages_are_listed(run):
    many = [hit(MARCH_DOC, n, str(n)) for n in range(14)]
    result, out = run(scripted("Done."), Corpus(answer(*many)))
    assert len(result["searched"][0]["page_leads"]) == 10
    assert out["messages"][0].content.count("/page/n") == 10


def test_a_town_elsewhere_on_the_page_does_not_tie_the_passage_to_the_section(run):
    model = scripted([propose(MARCH_38, OTHER, {"attribute": "Size", "value": "24-in."})], "Done.")
    result, _ = run(model, Corpus(answer(*HITS)))
    [claim] = result["claims"]
    town = next(c for c in claim["checks"] if c["name"] == "town_near")
    assert not town["passed"]  # Velmoor is on the page, in another paragraph
    assert FAR_TOWN not in result["citations"][0]["passage"]


def test_a_quote_from_the_next_page_is_not_on_this_one(run):
    model = scripted([propose(MARCH_38, NEXT_PAGE, SIZE_16)], "Done.")
    result, _ = run(model, Corpus(answer(*HITS)))
    assert result["claims"] == []
    assert "quote" in result["attempts"][0]["reason"]


def test_two_pages_of_one_issue_are_one_source(run):
    hits = [*HITS, hit(MARCH_DOC, 2, "39")]
    model = scripted(
        [propose(MARCH_38, QUOTE, SIZE_16)], [propose(MARCH_39, NEXT_PAGE, SIZE_16)], "Done."
    )
    result, _ = run(model, Corpus(answer(*hits)))
    assert [c["printed_page"] for c in result["citations"]] == ["38", "39"]
    assert {c["document"] for c in result["citations"]} == {IA + MARCH}
    for claim in result["claims"]:
        assert not next(c for c in claim["checks"] if c["name"] == "second_source")["passed"]


def test_a_page_with_no_printed_number_is_cited_without_one(run):
    quote = "The Blue Harrow Pipe Line has bought right of way near Velmoor."
    owner = {"attribute": "Ownership", "value": "Blue Harrow Pipe Line"}
    model = scripted([propose(AUGUST_17, quote, owner)], "Done.")
    result, _ = run(model, Corpus(answer(*HITS)), section(attributes=["Ownership"]))
    assert result["citations"][0]["printed_page"] is None
    assert result["citations"][0]["url"] == AUGUST_17


@pytest.mark.parametrize(
    ("leaf", "reason"), [(9, "no such page"), (1, "has no text")], ids=["past the end", "blank"]
)
def test_a_page_that_is_not_there_or_is_blank_cannot_be_read(run, leaf, reason):
    item = MARCH if leaf == 9 else AUGUST_17.split("/")[4]
    model = scripted([("read_page", {"url": f"{IA}{item}/page/n{leaf}"})], "Done.")
    result, out = run(model, Corpus(answer(*HITS)))
    assert replies(out)[0].startswith("Cannot be read") and reason in replies(out)[0]
    assert len(result["not_read"]) == 1


def test_a_link_to_a_whole_issue_still_reads_the_issue(run):
    model = scripted([("read_page", {"url": IA + MARCH, "find": ["Tarn Hollow"]})], "Done.")
    result, out = run(model, Corpus(answer(*HITS)))
    assert QUOTE in replies(out)[0] and "the best are shown" in replies(out)[0]
    corpus, web = result["searched"]
    assert (corpus["pages_read"], web["pages_read"]) == (0, 1)
    assert not any(p["opened"] for p in corpus["page_leads"])


# What can come of asking corpus, told apart


def test_with_no_address_nothing_is_asked_and_the_step_says_so(run):
    result, out = run(scripted("Done."), None)
    corpus = result["searched"][0]
    assert (corpus["ran"], corpus["why_not"], corpus["page_leads"]) == (
        False,
        "not available yet",
        [],
    )
    assert "journals" in out["messages"][0].content and "/page/n" not in out["messages"][0].content


@pytest.mark.parametrize(
    "failure",
    [httpx.ConnectError("no route to corpus.test"), 503, 422, {"unexpected": True}],
    ids=["no connection", "down", "refused", "another shape"],
)
def test_a_corpus_that_cannot_be_reached_is_said_so_and_the_web_is_still_searched(run, failure):
    model = scripted(web_search("Velmoor pipe line", IA + MARCH), "Done.")
    result, _ = run(model, Corpus(failure))
    corpus, web = result["searched"]
    assert result["status"] == "ok" and web["ran"]
    assert not corpus["ran"] and corpus["errors"] and corpus["page_leads"] == []
    assert corpus["why_not"].startswith("could not be reached")
    assert "corpus.test" not in json.dumps(corpus)  # the address is never shown


def test_no_match_is_said_of_what_is_loaded_and_costs_nothing_with_the_web_off(run):
    model = scripted()  # would raise if called
    result, _ = run(model, Corpus(answer()), web_search=False)
    corpus = result["searched"][0]
    assert (result["status"], corpus["ran"], corpus["page_leads"]) == ("ok", True, [])
    [unknown] = result["unknowns"]
    assert "No page loaded in our journals mentions" in unknown["note"]


class Down:
    """A source that answers for no page, or only for those named, or again after a time."""

    def __init__(self, source, *up, answers_after=1000):
        self.source, self.up, self.asked = source, up, []
        self.answers_after = answers_after

    def __getattr__(self, name):
        return getattr(self.source, name)

    def get(self, url):
        self.asked.append(url)
        if url in self.up or len(self.asked) > self.answers_after:
            return self.source.get(url)
        raise SourceUnavailable("archive.org did not answer")


@pytest.fixture
def archive_down(tmp_path, monkeypatch):
    """Runs a search whose pages are held by a source that is down."""
    monkeypatch.setattr("time.sleep", lambda _: None)

    def _run(*steps, up=(), web_search=False, **down):
        ctx = corpus_context(
            scripted(*steps), Corpus(answer(*HITS)), tmp_path, web_search=web_search
        )
        source = Down(ctx.source, *up, **down)
        ctx = dataclasses.replace(ctx, source=source)
        result = graph.invoke({"section": section()}, context=ctx)["result"]
        jsonschema.validate(result, SCHEMA)
        return result, source

    return _run


def test_a_source_that_does_not_answer_for_any_page_is_a_failure_never_not_found(archive_down):
    both = [("read_page", {"url": MARCH_38}), ("read_page", {"url": AUGUST_17})]
    result, source = archive_down(both, "Done.")
    assert (result["status"], result["failure"]) == ("failed", "pages_unavailable")
    assert len(source.asked) > 2 and result["unknowns"] == []  # each was tried again
    assert [(n["url"], n["unavailable"]) for n in result["not_read"]] == [
        (MARCH_38, True),
        (AUGUST_17, True),
    ]


def test_a_source_down_when_a_quote_is_checked_is_a_failure_too(archive_down):
    result, _ = archive_down([propose(MARCH_38, QUOTE, SIZE_16)], "Done.")
    assert (result["status"], result["failure"]) == ("failed", "pages_unavailable")


def test_with_one_page_read_the_one_that_did_not_answer_is_listed_as_not_read(archive_down):
    both = [("read_page", {"url": MARCH_38}), ("read_page", {"url": AUGUST_17})]
    result, _ = archive_down(both, "Done.", up=[MARCH_38])
    assert result["status"] == "ok" and len(result["pages_read"]) == 1
    assert [(n["url"], n["source"]) for n in result["not_read"]] == [(AUGUST_17, "archive.org")]


def test_a_page_that_opens_on_another_try_is_read_and_not_listed_as_not_read(archive_down):
    again = [("read_page", {"url": MARCH_38})]
    first, source = archive_down(again, "Done.")
    result, _ = archive_down(again, again, "Done.", answers_after=len(source.asked))
    assert first["status"] == "failed" and result["status"] == "ok"
    assert [p["url"] for p in result["pages_read"]] == [MARCH_38] and result["not_read"] == []


def test_a_page_a_quote_was_checked_on_was_opened_though_never_read_first(archive_down):
    bad = [propose(MARCH_38, "words that are nowhere on this page at all", SIZE_16)]
    then_down = [("read_page", {"url": AUGUST_17})]
    result, _ = archive_down(bad, then_down, "Done.", up=[MARCH_38])
    assert result["status"] == "ok" and len(result["attempts"]) == 1
    assert [p["url"] for p in result["pages_read"]] == [MARCH_38]
    corpus = result["searched"][0]
    assert corpus["pages_read"] == 1
    assert [p["opened"] for p in corpus["page_leads"] if p["url"] == MARCH_38] == [True]


@pytest.mark.parametrize("together", [True, False], ids=["in one step", "in two"])
def test_checking_a_quote_opens_no_page_past_the_allowance(run, monkeypatch, together):
    monkeypatch.setattr("src.cite.tools.PAGE_READS", 1)
    read, quote = ("read_page", {"url": AUGUST_17}), propose(MARCH_38, QUOTE, SIZE_16)
    steps = [[read, quote]] if together else [[read], [quote]]
    result, _ = run(scripted(*steps, "Done."), Corpus(answer(*HITS)), web_search=False)
    assert [p["url"] for p in result["pages_read"]] == [AUGUST_17]
    assert result["claims"] == [] and result["attempts"] == []


def test_a_quote_on_a_page_already_open_is_checked_with_the_allowance_used(run, monkeypatch):
    monkeypatch.setattr("src.cite.tools.PAGE_READS", 1)
    read, quote = ("read_page", {"url": MARCH_38}), propose(MARCH_38, QUOTE, SIZE_16)
    result, _ = run(scripted([read], [quote], "Done."), Corpus(answer(*HITS)), web_search=False)
    assert len(result["claims"]) == 1


def test_an_address_without_https_does_not_hide_that_the_page_did_not_answer(archive_down):
    bare = f"archive.org/details/{MARCH}"
    steps = [[("read_page", {"url": url})] for url in (bare, IA + MARCH)]
    result, _ = archive_down(*steps, "Done.", up=[bare], web_search=True)
    assert (result["status"], result["failure"]) == ("failed", "pages_unavailable")


@pytest.mark.parametrize(
    "then",
    [("read_page", {"url": MARCH_38}), propose(MARCH_38, QUOTE, SIZE_16)],
    ids=["read again", "quoted"],
)
def test_a_page_that_did_not_answer_and_then_refused_is_a_refusal(archive_down, monkeypatch, then):
    again = [("read_page", {"url": MARCH_38})]
    _, first = archive_down(again, "Done.")

    def refuse(self, url):
        self.asked.append(url)
        if len(self.asked) > len(first.asked):
            raise NotReadable("archive.org refused a program")
        raise SourceUnavailable("archive.org did not answer")

    monkeypatch.setattr(Down, "get", refuse)
    result, _ = archive_down(again, [then], "Done.")
    assert result["status"] == "ok"
    assert [(n["reason"], n["unavailable"]) for n in result["not_read"]] == [
        ("archive.org refused a program", False)
    ]


def test_an_item_is_one_place_however_its_address_is_written():
    whole = {place_of(f"https://archive.org/{form}/{MARCH}") for form in ("details", "stream")}
    assert len(whole) == 1 and place_of(MARCH_38) not in whole
    assert place_of(MARCH_38) == place_of(MARCH_38 + "/") != place_of(MARCH_39)


def test_a_web_address_is_one_place_with_or_without_www_and_a_closing_slash():
    assert place_of("https://www.example.org/stream/a/") == place_of("https://example.org/stream/a")
    assert place_of("https://example.org/a?p=1") != place_of("https://example.org/a?p=2")


def test_two_quotes_on_one_new_page_do_not_pass_the_allowance_together(run, monkeypatch):
    monkeypatch.setattr("src.cite.tools.PAGE_READS", 1)
    quotes = [propose(MARCH_38, QUOTE, SIZE_16), propose(MARCH_38, NEXT_PAGE, SIZE_16)]
    steps = [("read_page", {"url": AUGUST_17})], quotes, "Done."
    result, _ = run(scripted(*steps), Corpus(answer(*HITS)), web_search=False)
    assert [p["url"] for p in result["pages_read"]] == [AUGUST_17]


@pytest.mark.parametrize("url", [MARCH_39, IA + MARCH], ids=["the next page", "the whole issue"])
def test_with_the_web_off_only_a_listed_page_is_read_or_cited(run, url):
    quote = NEXT_PAGE if url == MARCH_39 else QUOTE
    model = scripted([("read_page", {"url": url})], [propose(url, quote, SIZE_16)], "Done.")
    result, out = run(model, Corpus(answer(*HITS)), web_search=False)
    assert all("only the page leads can be read" in reply for reply in replies(out))
    assert (result["pages_read"], result["claims"], result["searched"][1]["ran"]) == ([], [], False)
    assert [a["stage"] for a in result["attempts"]] == ["source"]


def test_pages_that_gave_no_claim_are_still_listed(run):
    model = scripted(
        [("read_page", {"url": MARCH_38})], [propose(MARCH_38, QUOTE, SIZE_16)], "Done."
    )
    judge = judge_says({("Size", "16-in."): "does_not_support"})
    result, _ = run(model, Corpus(answer(*HITS)), web_search=False, judge=judge)
    assert result["claims"] == [] and len(result["attempts"]) == 1
    assert len(result["searched"][0]["page_leads"]) == 2
    note = result["unknowns"][0]["note"]
    assert "2 pages of our journals listed, 1 read; 1 proposed values rejected" in note


@pytest.mark.parametrize(
    ("corpus", "reason"),
    [
        (None, "our journals are not set up (CITE_CORPUS_URL) and web search is off"),
        (Corpus(503), "our journals could not be reached and web search is off"),
        (Corpus(), "the section has no name or place to look for and web search is off"),
    ],
    ids=["not set up", "not reached", "nothing to ask for"],
)
def test_with_the_web_off_and_no_corpus_the_run_fails_and_says_which(run, corpus, reason):
    nothing_to_ask = corpus is not None and not corpus.answers
    raw = section(name=None, places=[], states=["TX"]) if nothing_to_ask else None
    result, _ = run(scripted(), corpus, raw, web_search=False)
    assert (result["status"], result["reason"]) == ("failed", reason)
    assert result["unknowns"] == [] and len(result["searched"]) == 2


def test_with_the_web_off_the_search_tool_is_not_offered(run):
    offered = []

    class Watching(type(scripted())):
        def bind_tools(self, tools, **kwargs):
            offered.append([t for t in tools if isinstance(t, dict)])
            return self

    def model():
        return Watching(messages=scripted("Done.").messages)

    run(model(), Corpus(answer(*HITS)), web_search=False)
    run(model(), Corpus(answer(*HITS)))
    off, on = offered
    assert off == [] and len(on) == 1


# How a run is set up


def test_the_address_comes_from_the_setting_and_is_not_used_offline(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "not-a-key")
    monkeypatch.setenv("CITE_CORPUS_URL", " ")
    with cite_session() as ctx:
        assert ctx.corpus is None and ctx.web_search
    monkeypatch.setenv("CITE_CORPUS_URL", "http://corpus.test/")
    with cite_session(web_search=False) as ctx:
        assert ctx.corpus is not None and not ctx.web_search
    with cite_session(offline=True) as ctx:
        assert ctx.corpus is None


def test_the_script_never_traces_and_can_leave_the_web_out(monkeypatch, tmp_path, capsys):
    traced, asked = [], {}

    @contextmanager
    def session(**kwargs):
        asked.update(kwargs)
        yield corpus_context(scripted("Done."), Corpus(answer(*HITS)), tmp_path, web_search=False)

    def stream(*args, **kwargs):
        traced.append(tracing_is_enabled())
        return graph.stream(*args, **kwargs)

    path = tmp_path / "section.json"
    path.write_text(json.dumps({"section": section()}))
    monkeypatch.setenv("LANGSMITH_TRACING", "true")
    monkeypatch.setattr("sys.argv", ["run", str(path), "--no-web"])
    monkeypatch.setattr(script, "cite_session", session)
    monkeypatch.setattr(script, "RUNS", tmp_path / "runs")
    monkeypatch.setattr(script, "graph", SimpleNamespace(stream=stream))
    with tracing_context(enabled=True):
        script.main()
    assert traced == [False] and asked == {"offline": False, "web_search": False}
    [page] = (tmp_path / "runs").glob("*/result.html")
    assert "2 pages listed, 0 read" in page.read_text() and "p. 38" in page.read_text()
    assert "· Our corpus of the journals: searched, 2 pages listed" in capsys.readouterr().out


def test_many_towns_stay_within_what_corpus_takes_in_one_question(run):
    corpus = Corpus(answer())
    towns = [f"Fort Town{chr(97 + n)}" for n in range(20)]
    run(scripted("Done."), corpus, section(name=None, places=towns))
    groups = [group for query in corpus.asked for group in phrases(query)]
    assert max(len(group) for group in groups) == 20
    assert towns in groups
    assert len(corpus.asked) < 25
