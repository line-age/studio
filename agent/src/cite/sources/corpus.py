"""Corpus, our own index of the journals: which pages mention the section.

Code asks it, before the model starts. A hit is a passage; the pages they stand on are
the page leads the model may open. A page lead is never evidence: a quote is checked
against the page's own text, which `web.py` fetches.
"""

import itertools
from collections.abc import Sequence
from typing import Literal, NamedTuple

import httpx
from pydantic import BaseModel, ValidationError

from src.cite.confidence import years_that_fit
from src.cite.schemas import JournalQuery, JournalStep, PageLead, SearchTerms, Snippet
from src.json_types import Json

MOST_HITS = 100  # the most passages corpus returns to one query
MOST_LEADS = 10
WIDER_YEARS = 5
MOST_IN_GROUP = 20  # the phrases corpus takes in one group
MOST_PAIRED = 6  # the towns asked for two by two: 15 questions
FEW_PAGES = 6  # fewer than this inside the years: wider years are asked too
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
    passages: int  # matched by the searches the pages listed came from
    leads: list[PageLead]
    asked: list[JournalQuery]
    strength: Literal["strong", "weak"] | None = None
    empty: Literal["years", "towns"] | None = None


class Asked(NamedTuple):
    query: JournalQuery
    hits: list["_Hit"]


class CorpusSource:
    def __init__(self, url: str, *, client: httpx.Client | None = None):
        self._url = f"{url.rstrip('/')}/api/v1/search"
        self._client = client or httpx.Client(timeout=TIMEOUT)

    def search(self, terms: SearchTerms) -> Found:
        """The pages that mention the section, best first: those with its name and one
        of its places in one passage, then those with its name alone. When no passage
        holds its name, its places are asked strictest first: two of them in one
        passage, one with a word for a line, the same with the words for each fact asked
        for, the same over wider years when that lists few pages, and one alone. The
        pages are then ordered by how much of that they hold. The terms hold a name or a
        place."""
        names = terms.names[:MOST_IN_GROUP]
        places = _place_forms(terms)
        years = years_that_fit(terms)
        asked: list[JournalQuery] = []

        def ask(
            step: JournalStep, together: list[list[str]], span: tuple[int, int] = years
        ) -> _Answer:
            answer = self._ask(together, span)
            asked.append(
                journal_query(f"code:{len(asked)}", "code", step, together, [], span, answer)
            )
            return answer

        if names:
            named = ask("name", [names])
            if named.results:
                hits = named.results
                if places:
                    hits = ask("name_and_town", [names, places]).results + hits
                return Found(named.total, _page_leads(hits, names, places), asked, "strong")
            if not places:
                return Found(0, [], asked, None, self._empty(terms, years))
        strong: list[tuple[str | None, _Hit]] = []
        matched = 0
        towns = list(terms.places.values())
        strict: list[tuple[JournalStep, str | None, list[list[str]]]] = []
        for one, other in itertools.combinations(towns[:MOST_PAIRED], 2):
            strict.append(("two_towns", None, [one, other]))
        if terms.line_words:
            strict.append(("town_and_line", None, [places, terms.line_words]))
            for fact, words in terms.fact_words.items():
                strict.append(("town_and_fact", fact, [places, terms.line_words, words]))
        for step, fact, together in strict:
            answer = ask(step, together)
            strong += [(fact, hit) for hit in answer.results]
            matched = max(matched, answer.total)
        if terms.line_words and len({hit.page.url for _, hit in strong}) < FEW_PAGES:
            wider = (years[0] - WIDER_YEARS, years[1] + WIDER_YEARS)
            answer = ask("wider_years", [places, terms.line_words], wider)
            strong += [(None, hit) for hit in answer.results]
            matched = max(matched, answer.total)
        alone = ask("town_alone", [places])
        if strong:
            return Found(
                matched, _page_leads(_best_first(strong, terms), names, places), asked, "strong"
            )
        if alone.results:
            return Found(alone.total, _page_leads(alone.results, names, places), asked, "weak")
        return Found(0, [], asked, None, self._empty(terms, years))

    def asked_by_model(
        self, call: str, together: list[list[str]], without: list[str], years: tuple[int, int]
    ) -> Asked:
        answer = self._ask(together, years, without)
        query = journal_query(f"model:{call}", "model", None, together, without, years, answer)
        return Asked(query, answer.results)

    def _empty(self, terms: SearchTerms, years: tuple[int, int]) -> Literal["years", "towns"]:
        if not terms.line_words:
            return "towns"
        return "towns" if self._ask([terms.line_words], years, size=1).total else "years"

    def _ask(
        self,
        groups: list[list[str]],
        years: tuple[int, int],
        without: Sequence[str] = (),
        size: int = MOST_HITS,
    ) -> _Answer:
        try:
            response = self._client.post(self._url, json=_query(groups, years, without, size))
            response.raise_for_status()
            return _Answer.model_validate_json(response.content)
        except httpx.HTTPStatusError as e:
            raise CorpusUnreachable(f"it answered {e.response.status_code}") from e
        except httpx.HTTPError as e:
            raise CorpusUnreachable("it did not answer") from e
        except ValidationError as e:
            raise CorpusUnreachable("its answer could not be read") from e


def journal_query(
    id: str,
    by: Literal["code", "model"],
    step: JournalStep | None,
    together: list[list[str]],
    without: list[str],
    years: tuple[int, int],
    answer: _Answer,
) -> JournalQuery:
    return JournalQuery(
        id=id,
        by=by,
        step=step,
        together=together,
        without=without,
        years=years,
        passages=answer.total,
        pages=len({hit.page.url for hit in answer.results}),
    )


def _query(
    groups: list[list[str]], years: tuple[int, int], without: Sequence[str], size: int
) -> Json:
    low, high = years
    query: Json = {
        "must": [
            {"bool": {"should": [{"phrase": phrase} for phrase in group]}} for group in groups
        ],
        "filter": {"date": {"gte": f"{low}-01-01", "lte": f"{high}-12-31"}},
    }
    if without:
        query["must_not"] = [{"phrase": phrase} for phrase in without]
    return {"query": {"bool": query}, "from": 0, "size": size}


def _place_forms(terms: SearchTerms) -> list[str]:
    """The places in one group: every place as written, then their other spellings, as
    many as corpus takes."""
    by_turn = itertools.zip_longest(*terms.places.values())
    return [form for turn in by_turn for form in turn if form][:MOST_IN_GROUP]


def _best_first(found: list[tuple[str | None, _Hit]], terms: SearchTerms) -> list[_Hit]:
    """The hits by how well their page matches: its towns first (three at most), a word
    for a line, then each fact whose words it holds beside them. Pages that match alike
    keep the order they came in."""
    town_of = {form.casefold(): town for town, forms in terms.places.items() for form in forms}
    lines = {word.casefold() for word in terms.line_words}
    towns: dict[str, set[str]] = {}
    others: dict[str, set[str]] = {}
    for fact, hit in found:
        said = {match.phrase.casefold() for match in hit.snippets}
        towns.setdefault(hit.page.url, set()).update(town_of[s] for s in said if s in town_of)
        others.setdefault(hit.page.url, set()).update(
            [*(["a line"] if said & lines else []), *([fact] if fact else [])]
        )

    def weight(url: str) -> int:
        about_a_line = "a line" in others[url]
        return 2 * min(len(towns[url]), 3) + len(others[url]) + about_a_line

    return sorted((hit for _, hit in found), key=lambda hit: -weight(hit.page.url))


def page_leads(hits: list[_Hit], names: list[str], places: list[str]) -> list[PageLead]:
    return _page_leads(hits, names, places)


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
