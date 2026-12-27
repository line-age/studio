"""The web source: the list is enforced before any request, text is read as paragraphs,
and offline it reads recorded documents only."""

import gzip

import httpx
import pytest

from src.cite.settings import load_sources
from src.cite.sources.base import NotAllowed, NotReadable, SourceUnavailable, words_of
from src.cite.sources.web import WebSource, link_to_quote
from tests.cite.support import DEC_14, fixture_source


def served(handler, tmp_path) -> WebSource:
    client = httpx.Client(transport=httpx.MockTransport(handler), follow_redirects=True)
    return WebSource(load_sources(), tmp_path, client=client)


def test_a_recorded_issue_is_read_as_text_with_its_title_and_date(source):
    doc = source.get(DEC_14)
    assert doc.source == "archive.org" and doc.source_name == "Internet Archive"
    assert doc.date.isoformat() == "1939-12-14" and doc.year == 1939
    assert doc.label == "The Oil and Gas Journal 1939-12-14: Vol 38 Iss 31"
    assert len(doc.words) > 1_500
    # Any address of the item is the same document.
    assert source.get(DEC_14 + "/page/n20/mode/2up") is doc


def test_offline_refuses_a_document_that_was_not_recorded(source):
    with pytest.raises(NotReadable, match="not among the recorded documents"):
        source.get("https://archive.org/details/sim_oil-gas-journal_1939-12-21_38_32")


@pytest.mark.parametrize(
    "url",
    [
        "https://en.wikipedia.org/wiki/Pipeline",
        "https://archive.org.evil.example/details/x",
        "https://notarchive.org/details/x",
        "ftp://archive.org/details/x",
        "not an address",
    ],
)
def test_an_address_off_the_list_is_refused_without_a_request(url, tmp_path):
    def never(request):
        raise AssertionError(f"requested {request.url}")

    with pytest.raises(NotAllowed):
        served(never, tmp_path).get(url)


def test_a_subdomain_of_a_listed_source_is_allowed():
    source = fixture_source()
    assert source.source_for("https://chroniclingamerica.loc.gov/lccn/x").domain == "loc.gov"
    assert source.source_for("https://www.archive.org/details/x").domain == "archive.org"


def test_internet_archive_is_read_as_the_items_text_file_and_kept(tmp_path):
    asked = []

    def handler(request):
        asked.append(request.url.path)
        if request.url.path.endswith("/metadata"):
            return httpx.Response(200, json={"result": {"title": "Gas  Age", "date": "1931-05-02"}})
        return httpx.Response(200, text="A headline\n\nFirst paragraph of\nthe item.\n\nSecond.")

    source = served(handler, tmp_path)
    doc = source.get("https://archive.org/details/gas-age_1931/page/n4/mode/2up")
    assert sorted(asked) == [
        "/download/gas-age_1931/gas-age_1931_djvu.txt",
        "/metadata/gas-age_1931/metadata",
    ]
    assert (doc.url, doc.title, doc.year) == (
        "https://archive.org/details/gas-age_1931",
        "Gas Age",
        1931,
    )
    assert list(doc.paragraphs().values()) == [
        ["A", "headline"],
        ["First", "paragraph", "of", "the", "item."],
        ["Second."],
    ]
    # Read again by a new source: from the kept file, with no request.
    again = WebSource(load_sources(), tmp_path, offline=True).get(doc.url)
    assert again.words == doc.words and len(asked) == 2


def test_a_web_page_is_read_as_its_visible_text(tmp_path):
    words = " ".join(f"word{n}" for n in range(60))
    page = (
        "<html><head><title>Opinion  of the court</title><style>p{}</style></head><body>"
        "<nav>Menu</nav><h1>Smith v. Gas Co.</h1><p>The line ran from A to B.</p>"
        f"<script>var x = 1;</script><p>{words}</p></body></html>"
    )

    def handler(request):
        return httpx.Response(200, html=page)

    doc = served(handler, tmp_path).get("https://law.justia.com/cases/1")
    assert doc.title == "Opinion of the court" and doc.date is None and doc.year is None
    text = [" ".join(ws) for ws in doc.paragraphs().values()]
    assert text[:2] == ["Smith v. Gas Co.", "The line ran from A to B."]
    assert "Menu" not in " ".join(text) and "var" not in " ".join(text)


@pytest.mark.parametrize(
    ("response", "error", "reason"),
    [
        (
            httpx.Response(403, text="Just a moment..."),
            NotReadable,
            "refused a program",
        ),
        (httpx.Response(404), NotReadable, "answered 404"),
        (httpx.Response(503), SourceUnavailable, "try again later"),
        (
            httpx.Response(200, content=b"%PDF", headers={"content-type": "application/pdf"}),
            NotReadable,
            "not a text page",
        ),
        (
            httpx.Response(200, html="<html><body><div id=app></div></body></html>"),
            NotReadable,
            "without a browser",
        ),
    ],
)
def test_a_page_that_cannot_be_read_says_why(response, error, reason, tmp_path):
    with pytest.raises(error, match=reason):
        served(lambda request: response, tmp_path).get("https://www.loc.gov/item/1/")


def test_a_source_that_does_not_answer_is_unavailable(tmp_path):
    def handler(request):
        raise httpx.ConnectTimeout("slow")

    with pytest.raises(SourceUnavailable, match="did not answer"):
        served(handler, tmp_path).get("https://www.loc.gov/item/1/")


def test_the_link_opens_internet_archive_at_the_quoted_words(source):
    doc = source.get(DEC_14)
    link = link_to_quote(doc, "The Illinois Pipe Line Co. is laying a 10-in. line")
    assert link == DEC_14 + "?q=%22The%20Illinois%20Pipe%20Line%20Co.%20is%22"


def test_blank_lines_split_paragraphs():
    words = words_of("One two\nthree\n\n\n\nFour")
    assert [(w.text, w.paragraph) for w in words] == [
        ("One", 0), ("two", 0), ("three", 0), ("Four", 1),
    ]  # fmt: skip


@pytest.mark.parametrize("broken", ["pageindex", "searchtext"])
def test_a_page_whose_files_cannot_be_unpacked_is_not_readable(tmp_path, broken):
    def handler(request):
        if broken in request.url.path:
            return httpx.Response(200, content=b"not gzip")
        return httpx.Response(200, content=gzip.compress(b"[[0, 4, 0, 0]]"))

    with pytest.raises(NotReadable, match="the text of this issue cannot be read"):
        served(handler, tmp_path).get("https://archive.org/details/gas-age_1931/page/n0")
