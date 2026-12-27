"""Corpus, our own index of the journals: which pages mention the section.

Code asks it, before the model starts. A hit is a passage; the pages they stand on are
the page leads the model may open. A page lead is never evidence: a quote is checked
against the page's own text, which `web.py` fetches.
"""

from typing import NamedTuple

import httpx
from pydantic import BaseModel, ValidationError

from src.cite.confidence import years_that_fit
from src.cite.schemas import PageLead, SearchTerms, Snippet
from src.json_types import Json

MOST_HITS = 100  # the most passages corpus returns to one query
MOST_LEADS = 10
TIMEOUT = 30.0


class CorpusUnreachable(Exception):
    """Corpus did not answer a search. The message never holds its address."""


class _Document(BaseModel):
    title: str
    publication_date: str


class _Page(BaseModel):
    page_number: str | None = None
    url: str


class _Match(BaseModel):
    """One phrase found in one text: a text two phrases match comes twice."""

    phrase: str
    text: str
    match_start: int
    match_end: int


class _Hit(BaseModel):
    document: _Document
    page: _Page
    snippets: list[_Match] = []


class _Answer(BaseModel):
    total: int  # every passage that matches, not only those returned
    results: list[_Hit]


class Found(NamedTuple):
    passages: int  # matched by the broadest search made
    leads: list[PageLead]


class CorpusSource:
    def __init__(self, url: str, *, client: httpx.Client | None = None):
        self._url = f"{url.rstrip('/')}/api/v1/search"
        self._client = client or httpx.Client(timeout=TIMEOUT)

    def search(self, terms: SearchTerms) -> Found:
        """The pages that mention the section, best first: those with its name and one
        of its places in one passage, then those with its name alone. When no passage
        holds its name, those with its places alone. The terms hold a name or a place."""
        names = terms.names
        places = [form for forms in terms.places.values() for form in forms]
        years = years_that_fit(terms)
        broadest = self._ask([names or places], years)
        hits = broadest.results
        if names and places:
            if broadest.results:
                hits = self._ask([names, places], years).results + hits
            else:
                broadest = self._ask([places], years)
                hits = broadest.results
        return Found(broadest.total, _page_leads(hits, names, places))

    def _ask(self, groups: list[list[str]], years: tuple[int, int]) -> _Answer:
        """The passages that hold one phrase of every group, in these years."""
        try:
            response = self._client.post(self._url, json=_query(groups, years))
            response.raise_for_status()
            return _Answer.model_validate_json(response.content)
        except httpx.HTTPStatusError as e:
            raise CorpusUnreachable(f"it answered {e.response.status_code}") from e
        except httpx.HTTPError as e:
            raise CorpusUnreachable("it did not answer") from e
        except ValidationError as e:
            raise CorpusUnreachable("its answer could not be read") from e


def _query(groups: list[list[str]], years: tuple[int, int]) -> Json:
    low, high = years
    return {
        "query": {
            "bool": {
                "must": [
                    {"bool": {"should": [{"phrase": phrase} for phrase in group]}}
                    for group in groups
                ],
                "filter": {"date": {"gte": f"{low}-01-01", "lte": f"{high}-12-31"}},
            }
        },
        "from": 0,
        "size": MOST_HITS,
    }


def _page_leads(hits: list[_Hit], names: list[str], places: list[str]) -> list[PageLead]:
    """Passages merged by page, in the order each page first came up."""
    leads: dict[str, PageLead] = {}
    matches: dict[str, list[_Match]] = {}
    for hit in hits:
        url = hit.page.url
        if url not in leads and len(leads) == MOST_LEADS:
            continue
        leads.setdefault(
            url,
            PageLead(
                title=hit.document.title,
                date=hit.document.publication_date,
                printed_page=hit.page.page_number,
                url=url,
            ),
        )
        matches.setdefault(url, []).extend(hit.snippets)

    def apart(snippet: Snippet) -> bool:
        held = {p.casefold() for p in snippet.phrases}
        return not all(held & {f.casefold() for f in forms} for forms in (names, places))

    for url, lead in leads.items():
        # A sort keeps the order of what it does not tell apart.
        lead.snippets = sorted(_snippets(matches[url]), key=apart)
    return list(leads.values())


def _snippets(matches: list[_Match]) -> list[Snippet]:
    """Each text once, with every phrase it holds and where they stand."""
    by_text: dict[str, list[_Match]] = {}
    for match in matches:
        by_text.setdefault(match.text, []).append(match)
    return [
        Snippet(
            text=text,
            phrases=list(dict.fromkeys(m.phrase for m in found)),
            spans=_joined([(m.match_start, m.match_end) for m in found]),
        )
        for text, found in by_text.items()
    ]


def _joined(spans: list[tuple[int, int]]) -> list[tuple[int, int]]:
    """The spans in order, those that overlap made one."""
    out: list[tuple[int, int]] = []
    for start, end in sorted(spans):
        if out and start < out[-1][1]:
            out[-1] = (out[-1][0], max(end, out[-1][1]))
        else:
            out.append((start, end))
    return out
