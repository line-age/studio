"""An invented corpus and an invented journal, answered in process: no network.

The corpus response is in the format of 2026-12-22 (line-age/studio#104). Every name,
place, journal and page here is made up.
"""

import dataclasses
import gzip
import json
import re
from pathlib import Path
from typing import Any

import httpx
from langchain_core.runnables import Runnable

from src.cite.schemas import CiteContext
from src.cite.settings import load_sources
from src.cite.sources.corpus import CorpusSource
from src.cite.sources.web import WebSource
from tests.cite.support import ScriptedModel, context

CORPUS_URL = "http://corpus.test"
IA = "https://archive.org/details/"
MARCH = "sim_example-gas-journal_1930-03-06_12_4"
AUGUST = "sim_example-gas-journal_1929-08-15_11_7"
MARCH_38 = f"{IA}{MARCH}/page/n1"
MARCH_39 = f"{IA}{MARCH}/page/n2"
AUGUST_17 = f"{IA}{AUGUST}/page/n0"

QUOTE = "The Blue Harrow Pipe Line Co. is laying a 16-in. line from Velmoor to Tarn Hollow."
NEXT_PAGE = "The Blue Harrow Pipe Line Co. said its 16-in. line will be in service by fall."
FAR_TOWN = "A new bank opened at Velmoor last week."
OTHER = "The Orrin Oil Co. completed a 24-in. line to the coast this week."

# Each issue's pages, by leaf: lines parted by single breaks, as Internet Archive has them.
# The first page holds letters of more than one byte: offsets count characters.
PAGES = {
    MARCH: [
        "Café Émile, naïve façade: the cover\n",
        f"38\nPIPE LINE NEWS\n{QUOTE}\n{OTHER}\n" + "Filler of no use. " * 500 + f"\n{FAR_TOWN}\n",
        f"39\n{NEXT_PAGE}\n",
    ],
    AUGUST: ["The Blue Harrow Pipe Line has bought right of way near Velmoor.\n", " \n"],
}


def document(item: str, date: str, volume: str, issue: str) -> dict[str, Any]:
    return {
        "identifier": item,
        "title": f"Example Gas Journal {date}: Vol {volume} Iss {issue}",
        "publication_date": date,
        "volume": volume,
        "issue": issue,
        "source_url": IA + item,
    }


MARCH_DOC = document(MARCH, "1930-03-06", "12", "4")
AUGUST_DOC = document(AUGUST, "1929-08-15", "11", "7")


def snippet(phrase: str, text: str) -> dict[str, Any]:
    start = text.index(phrase)
    return {
        "phrase": phrase,
        "text": text,
        "match_start": start,
        "match_end": start + len(phrase),
    }


def hit(doc: dict, leaf: int, page: str | None, *snippets: dict, score: float = 10.0) -> dict:
    return {
        "document": doc,
        "page": {
            "leaf_number": leaf,
            "page_number": page,
            "url": f"{doc['source_url']}/page/n{leaf}",
        },
        "snippets": list(snippets),
        "score": score,
    }


CREWS = snippet("Velmoor", "Crews are stringing pipe north of Velmoor.")
NAMED = snippet("Blue Harrow Pipe Line", "The Blue Harrow Pipe Line Co.")
WORK = snippet(
    "Blue Harrow Pipe Line",
    "Work for the Blue Harrow Pipe Line is expected to continue until fall.",
)
BOTH = "The Blue Harrow Pipe Line has bought right of way near Velmoor."
# Two passages of one page, then one of another issue with no printed page number.
HITS = [
    hit(MARCH_DOC, 1, "38", NAMED, CREWS, score=14.2),
    hit(MARCH_DOC, 1, "38", CREWS, WORK, score=13.1),
    hit(
        AUGUST_DOC,
        0,
        None,
        snippet("Blue Harrow Pipe Line", BOTH),
        snippet("Velmoor", BOTH),
        score=11.6,
    ),
]


def answer(*hits: dict, total: int | None = None) -> dict:
    return {
        "total": len(hits) if total is None else total,
        "from": 0,
        "size": 100,
        "results": list(hits),
    }


class Corpus:
    """What corpus answers, one body (or status, or error) a query, and what it was asked."""

    def __init__(self, *answers: Any):
        self.answers = list(answers)
        self.asked: list[dict] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        assert (request.method, request.url.path) == ("POST", "/api/v1/search")
        self.asked.append(json.loads(request.content))
        said = self.answers[min(len(self.asked), len(self.answers)) - 1]
        if isinstance(said, Exception):
            raise said
        if isinstance(said, int):
            return httpx.Response(said)
        return httpx.Response(200, json=said)


def archive(request: httpx.Request) -> httpx.Response:
    """Internet Archive: an item's catalogue record, its text and its page index."""
    path = request.url.path
    for item, pages in PAGES.items():
        text = "".join(pages)
        if path == f"/metadata/{item}/metadata":
            date = item.split("_")[2]
            title = f"Example Gas Journal {date}"
            return httpx.Response(200, json={"result": {"title": title, "date": date}})
        if path == f"/download/{item}/{item}_djvu.txt":
            return httpx.Response(200, text=text.replace("\n", "\n\n"))
        if path == f"/download/{item}/{item}_hocr_searchtext.txt.gz":
            return httpx.Response(200, content=gzip.compress(text.encode()))
        if path == f"/download/{item}/{item}_hocr_pageindex.json.gz":
            index, at = [], 0
            for page in pages:
                index.append([at, at + len(page), 0, 0])
                at += len(page)
            return httpx.Response(200, content=gzip.compress(json.dumps(index).encode()))
    return httpx.Response(404)


def corpus_context(
    model: ScriptedModel,
    corpus: Corpus | None,
    cache: Path,
    *,
    web_search: bool = True,
    judge: Runnable | None = None,
) -> CiteContext:
    """A run's context with this corpus and this archive behind it."""
    source = WebSource(
        load_sources(), cache, client=httpx.Client(transport=httpx.MockTransport(archive))
    )
    asked = corpus and CorpusSource(
        CORPUS_URL, client=httpx.Client(transport=httpx.MockTransport(corpus))
    )
    return dataclasses.replace(
        context(model, judge), source=source, corpus=asked, web_search=web_search
    )


WINTER = "sim_example-gas-journal_1948-02-05_30_2"
SPRING = "sim_example-gas-journal_1948-05-06_30_5"
LATER = "sim_example-gas-journal_1953-06-04_35_6"
WINTER_DOC = document(WINTER, "1948-02-05", "30", "2")
SPRING_DOC = document(SPRING, "1948-05-06", "30", "5")
LATER_DOC = document(LATER, "1953-06-04", "35", "6")

DIRECTORY = "Dunmore Supply Co., Box 12, Pell Creek ........ Harlan Tool Co., Box 4, Wessex"
SURNAME = "Orrin has been named sales manager of the northern districts."
COUNTY = "Crews finished 40 miles of 20-in. pipe line from Vale County to Orrin County, Texas."
LAYING = "The Kestrel Gas Co. is laying a 12-in. line from Pell Creek to Orrin."
COMPANY = "Kestrel Gas Co. said its new 12-in. gas line will be in service by fall."
LATE = "A gas line reached Pell Creek this spring."

PAGES |= {
    WINTER: [f"{DIRECTORY}\n", f"{SURNAME}\n", f"{COUNTY}\n"],
    SPRING: [f"PIPE LINE NEWS\n{LAYING}\n", f"{COMPANY}\n"],
    LATER: [f"{LATE}\n"],
}
PASSAGES = [
    (WINTER_DOC, 0, "10", DIRECTORY),
    (WINTER_DOC, 1, "11", SURNAME),
    (WINTER_DOC, 2, "12", COUNTY),
    (SPRING_DOC, 0, "40", LAYING),
    (SPRING_DOC, 1, "41", COMPANY),
    (LATER_DOC, 0, "7", LATE),
]


def page_of(doc: dict, leaf: int) -> str:
    return f"{doc['source_url']}/page/n{leaf}"


def _at(phrase: str, text: str) -> re.Match[str] | None:
    return re.search(rf"(?<!\w){re.escape(phrase)}(?!\w)", text, re.IGNORECASE)


class Journal:
    def __init__(self, *passages: tuple[dict, int, str, str]):
        self.passages = passages
        self.asked: list[dict] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        assert (request.method, request.url.path) == ("POST", "/api/v1/search")
        body = json.loads(request.content)
        self.asked.append(body)
        query = body["query"]["bool"]
        dates = query["filter"]["date"]
        hits = []
        for doc, leaf, page, text in self.passages:
            if not dates["gte"] <= doc["publication_date"] <= dates["lte"]:
                continue
            groups = [
                [p["phrase"] for p in clause["bool"]["should"] if _at(p["phrase"], text)]
                for clause in query["must"]
            ]
            if not all(groups) or any(_at(p["phrase"], text) for p in query.get("must_not", [])):
                continue
            found = dict.fromkeys(phrase for group in groups for phrase in group)
            snippets = []
            for phrase in found:
                match = _at(phrase, text)
                assert match
                snippets.append(
                    {
                        "phrase": phrase,
                        "text": text,
                        "match_start": match.start(),
                        "match_end": match.end(),
                    }
                )
            hits.append(hit(doc, leaf, page, *snippets))
        return httpx.Response(
            200,
            json={
                "total": len(hits),
                "from": 0,
                "size": body["size"],
                "results": hits[: body["size"]],
            },
        )
