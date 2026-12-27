"""Read a web address as text, for the sources on the list and no others.

The model finds addresses with its web search; this module fetches them, so a quote is
always checked against text code fetched itself. An address off the list is refused
before any request is made.

Every document read is kept under `cache_dir` as one small file. With `offline=True`
only those files are read: tests and replayed runs never touch the network.
"""

import gzip
import hashlib
import json
import re
import zlib
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx
from pydantic import TypeAdapter, ValidationError

from src.cite.sources.base import (
    Doc,
    NotAllowed,
    NotReadable,
    Source,
    SourceUnavailable,
    words_of,
)
from src.clients.store_client import as_object, object_in
from src.json_types import Json

# A catalogue record's title: text, or a list of texts.
_TITLE: TypeAdapter[str | list[str] | None] = TypeAdapter(str | list[str] | None)

MAX_BYTES = 6_000_000
TIMEOUT = 30.0
_IA_ITEM = re.compile(r"^/(?:details|stream|download)/([^/?#]+)")
# One page of an item, by its place in the scan: exactly the form corpus links to. Any
# other address of an item, a viewer's included, is the whole item.
_IA_PAGE = re.compile(r"^/details/[^/?#]+/page/n(\d+)/?$")
# A page's place in its item's text: where it starts and ends, in characters.
_PAGE_INDEX: TypeAdapter[list[tuple[int, int, int, int]]] = TypeAdapter(
    list[tuple[int, int, int, int]]
)
_DATE = re.compile(r"(1[89]\d\d)-(\d\d)-(\d\d)")
_YEAR = re.compile(r"\b(1[89]\d\d)\b")


def host_of(url: str) -> str:
    return (urlsplit(url).hostname or "").casefold().removeprefix("www.")


class WebSource:
    def __init__(
        self,
        sources: list[Source],
        cache_dir: Path,
        *,
        offline: bool = False,
        user_agent: str = "cite-agent",
        client: httpx.Client | None = None,
    ):
        self.sources = sources
        self.cache_dir = cache_dir
        self.offline = offline
        self._client = client
        self._user_agent = user_agent
        self._docs: dict[str, Doc] = {}

    def source_for(self, url: str) -> Source | None:
        """The listed source an address belongs to: its domain or a subdomain of it."""
        if urlsplit(url).scheme not in ("http", "https"):
            return None
        host = host_of(url)
        for s in self.sources:
            if host == s.domain or host.endswith("." + s.domain):
                return s
        return None

    def domains(self) -> list[str]:
        return [s.domain for s in self.sources]

    def get(self, url: str) -> Doc:
        """The document at an address. Raises NotAllowed, NotReadable, SourceUnavailable."""
        source = self.source_for(url)
        if source is None:
            raise NotAllowed(f"{host_of(url) or url} is not on the list of sources")
        key = self._key(source, url)
        if key in self._docs:
            return self._docs[key]
        path = self.cache_dir / f"{hashlib.sha1(key.encode()).hexdigest()[:16]}.json.gz"
        if path.exists():
            raw = json.loads(gzip.decompress(path.read_bytes()))
        elif self.offline:
            raise NotReadable(f"{key} is not among the recorded documents")
        else:
            raw = self._fetch(source, url)
            self.cache_dir.mkdir(parents=True, exist_ok=True)
            path.write_bytes(gzip.compress(json.dumps(raw).encode()))
        doc = Doc(
            url=raw["url"],
            issue=raw.get("issue"),
            source=source.domain,
            source_name=source.name,
            title=" ".join(raw["title"].split()),
            date=date.fromisoformat(raw["date"]) if raw.get("date") else None,
            year=raw.get("year"),
            words=words_of(raw["text"]),
        )
        if not doc.words:
            raise NotReadable(f"{key} has no text")
        self._docs[key] = doc
        return doc

    def _key(self, source: Source, url: str) -> str:
        if source.route == "internet_archive":
            leaf = _ia_leaf(url)
            page = "" if leaf is None else f"/page/n{leaf}"
            return f"archive.org/details/{_ia_item(url)}{page}"
        return _plain(url)

    def _fetch(self, source: Source, url: str) -> Json:
        if source.route == "internet_archive":
            leaf = _ia_leaf(url)
            item = _ia_item(url)
            return (
                self._internet_archive(item)
                if leaf is None
                else self._internet_archive_page(item, leaf)
            )
        return self._html(url)

    def _request(self, url: str) -> httpx.Response:
        client = self._client or httpx.Client(
            timeout=TIMEOUT,
            follow_redirects=True,
            headers={"User-Agent": self._user_agent},
        )
        try:
            response = client.get(url)
        except httpx.HTTPError as e:
            raise SourceUnavailable(f"{host_of(url)} did not answer") from e
        finally:
            if self._client is None:
                client.close()
        if response.status_code in (429, 500, 502, 503, 504):
            raise SourceUnavailable(
                f"{host_of(url)} answered {response.status_code}; try again later"
            )
        if response.status_code in (401, 403):
            raise NotReadable(f"{host_of(url)} refused a program")
        if response.status_code != 200:
            raise NotReadable(f"{host_of(url)} answered {response.status_code}")
        if len(response.content) > MAX_BYTES:
            raise NotReadable(f"{host_of(url)}: the page is too large to read")
        return response

    def _internet_archive(self, item: str) -> Json:
        """An item's plain text file and its catalogue record: text only, no images."""
        text = self._request(f"https://archive.org/download/{item}/{item}_djvu.txt").text
        return {**self._ia_record(item), "text": text}

    def _internet_archive_page(self, item: str, leaf: int) -> Json:
        """One page of an item: its lines, each a paragraph of its own, so a town
        elsewhere on the page is not taken for one beside the quote."""
        files = f"https://archive.org/download/{item}/{item}"
        try:
            index = _PAGE_INDEX.validate_json(
                gzip.decompress(self._request(f"{files}_hocr_pageindex.json.gz").content)
            )
            text = gzip.decompress(
                self._request(f"{files}_hocr_searchtext.txt.gz").content
            ).decode()
        except (OSError, EOFError, zlib.error, UnicodeDecodeError, ValidationError) as e:
            raise NotReadable("archive.org: the text of this issue cannot be read") from e
        if leaf >= len(index):
            raise NotReadable(f"archive.org: no such page in {item}")
        start, end, *_ = index[leaf]
        record = self._ia_record(item)
        return {
            **record,
            "url": f"{record['url']}/page/n{leaf}",
            "issue": record["url"],
            "text": "\n\n".join(text[start:end].splitlines()),
        }

    def _ia_record(self, item: str) -> Json:
        """An item's address, title and date, from its catalogue record."""
        answer = as_object(self._request(f"https://archive.org/metadata/{item}/metadata").json())
        meta = object_in(answer or {}, "result")
        try:  # one title, or several: the first
            given = _TITLE.validate_python(meta.get("title"))
        except ValidationError:
            given = None
        title = given[0] if isinstance(given, list) and given else given or None
        found = _DATE.search(str(meta.get("date") or "")) or _DATE.search(item)
        year = _YEAR.search(str(meta.get("date") or meta.get("year") or item))
        return {
            "url": f"https://archive.org/details/{item}",
            "title": title or item,
            "date": "-".join(found.groups()) if found else None,
            "year": int(found.group(1)) if found else (int(year.group(1)) if year else None),
        }

    def _html(self, url: str) -> Json:
        response = self._request(url)
        kind = response.headers.get("content-type", "").split(";")[0].strip()
        if kind == "text/plain":
            return {"url": url, "title": host_of(url), "text": response.text}
        if kind not in ("text/html", "application/xhtml+xml"):
            raise NotReadable(f"{host_of(url)}: not a text page ({kind or 'unknown'})")
        page = _Page()
        page.feed(response.text)
        text = page.text()
        if len(text.split()) < 40:
            raise NotReadable(f"{host_of(url)}: the page has no text without a browser")
        return {"url": url, "title": page.title.strip() or host_of(url), "text": text}


def _ia_item(url: str) -> str:
    m = _IA_ITEM.match(urlsplit(url).path)
    if not m:
        raise NotReadable("not an Internet Archive item address (archive.org/details/...)")
    return m.group(1)


def _ia_leaf(url: str) -> int | None:
    """The page an address names; None: the whole item."""
    m = _IA_PAGE.match(urlsplit(url).path)
    return int(m.group(1)) if m else None


def page_of(url: str) -> tuple[str, int] | None:
    """The item and page an address names, however it is written; None: not one page."""
    leaf = _ia_leaf(url)
    return None if leaf is None else (_ia_item(url), leaf)


def _plain(url: str) -> str:
    """An address without what does not change the page: www, a closing slash, a fragment."""
    parts = urlsplit(url)
    query = f"?{parts.query}" if parts.query else ""
    return f"{host_of(url)}{parts.path.rstrip('/')}{query}"


def place_of(url: str) -> tuple[str, int] | str:
    """What to compare two addresses by: the page they name, the Internet Archive item
    however its address is written, or else the plain address. One no source can fetch,
    without http, is only itself: refusing it says nothing of the page."""
    if urlsplit(url).scheme not in ("http", "https"):
        return url
    if page := page_of(url):
        return page
    archive = host_of(url) == "archive.org"
    item = _IA_ITEM.match(urlsplit(url).path) if archive else None
    return "https://" + (f"archive.org/details/{item.group(1)}" if item else _plain(url))


def link_to_quote(doc: Doc, page_text: str) -> str:
    """Where a person opens the document; for an issue on Internet Archive, at the
    quoted words; for one page, that page."""
    if doc.source != "archive.org" or doc.issue:
        return doc.url
    words = page_text.split()[:6]
    return f"{doc.url}?q={quote(chr(34) + ' '.join(words) + chr(34))}" if words else doc.url


_BLOCK = {
    "p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section",
    "article", "blockquote", "pre", "td", "table", "ul", "ol",
}  # fmt: skip
_SKIP = {"script", "style", "noscript", "nav", "header", "footer", "form", "svg"}


class _Page(HTMLParser):
    """Visible text of a page, a blank line between blocks; menus and scripts left out."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = ""
        self._parts: list[str] = []
        self._skip = 0
        self._in_title = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in _SKIP:
            self._skip += 1
        elif tag == "title":
            self._in_title = True
        elif tag in _BLOCK:
            self._parts.append("\n\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in _SKIP:
            self._skip = max(0, self._skip - 1)
        elif tag == "title":
            self._in_title = False
        elif tag in _BLOCK:
            self._parts.append("\n\n")

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title += data
        elif not self._skip:
            self._parts.append(data)

    def text(self) -> str:
        blocks = (" ".join(b.split()) for b in "".join(self._parts).split("\n\n"))
        return "\n\n".join(b for b in blocks if b)
