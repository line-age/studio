"""Corpus, our own index of the journals: which pages mention the section.

Code asks it, before the model starts. A hit is a passage; the pages they stand on are
the page leads the model may open. A page lead is never evidence: a quote is checked
against the page's own text, which `web.py` fetches.
"""

import httpx
from pydantic import BaseModel, ValidationError

from src.cite.confidence import years_that_fit
from src.cite.schemas import PageLead, SearchTerms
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


class _Snippet(BaseModel):
    text: str


class _Hit(BaseModel):
    document: _Document
    page: _Page
    snippets: list[_Snippet] = []


class _Answer(BaseModel):
    results: list[_Hit]


class CorpusSource:
    def __init__(self, url: str, *, client: httpx.Client | None = None):
        self._url = f"{url.rstrip('/')}/api/v1/search"
        self._client = client or httpx.Client(timeout=TIMEOUT)

    def search(self, terms: SearchTerms) -> list[PageLead]:
        """The pages that mention the section, best first: those with its name and one
        of its places in one passage, then those with its name alone. When no passage
        holds its name, those with its places alone. The terms hold a name or a place."""
        names = terms.names
        places = [form for forms in terms.places.values() for form in forms]
        years = years_that_fit(terms)
        if names and places:
            alone = self._ask([names], years)
            if alone:
                hits = self._ask([names, places], years) + alone
            else:
                hits = self._ask([places], years)
        else:
            hits = self._ask([names or places], years)
        return _page_leads(hits)

    def _ask(self, groups: list[list[str]], years: tuple[int, int]) -> list[_Hit]:
        """The passages that hold one phrase of every group, in these years."""
        try:
            response = self._client.post(self._url, json=_query(groups, years))
            response.raise_for_status()
            return _Answer.model_validate_json(response.content).results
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


def _page_leads(hits: list[_Hit]) -> list[PageLead]:
    """Passages merged by page, in the order each page first came up."""
    leads: dict[str, PageLead] = {}
    for hit in hits:
        lead = leads.setdefault(
            hit.page.url,
            PageLead(
                title=hit.document.title,
                date=hit.document.publication_date,
                printed_page=hit.page.page_number,
                url=hit.page.url,
            ),
        )
        lead.snippets = list(dict.fromkeys([*lead.snippets, *(s.text for s in hit.snippets)]))
    return list(leads.values())[:MOST_LEADS]
