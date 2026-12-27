"""What the agent, the verifier and the result need from any source: a document as text.

A document is one web address read as plain text: a journal issue, a newspaper page, a
court opinion. Words keep their reading order and the paragraph they stand in; there are
no page images and no word positions.
"""

import datetime as dt

from pydantic import BaseModel


class SourceUnavailable(Exception):
    """The source did not answer (network, throttling, server error). Retryable."""


class NotReadable(Exception):
    """The address cannot be read as text; the message says why, safe to show."""


class NotAllowed(NotReadable):
    """The address is not on the list of sources."""


class Source(BaseModel):
    """One entry of config/sources.toml."""

    domain: str
    name: str
    route: str = "html"  # how its text is fetched: "internet_archive" or "html"


class Word(BaseModel):
    text: str
    paragraph: int


class Doc(BaseModel):
    url: str  # where a person opens it
    issue: str | None = None  # one page of an issue: the issue's own address
    source: str  # the source's domain, as listed
    source_name: str
    title: str
    date: dt.date | None = None
    year: int | None = None  # known even when only the year is
    words: list[Word]

    @property
    def document(self) -> str:
        """What counts as one source: two pages of an issue are the same document."""
        return self.issue or self.url

    @property
    def label(self) -> str:
        when = self.date.isoformat() if self.date else str(self.year or "undated")
        return self.title if when in self.title else f"{self.title}, {when}"

    def paragraphs(self) -> dict[int, list[str]]:
        found: dict[int, list[str]] = {}
        for w in self.words:
            found.setdefault(w.paragraph, []).append(w.text)
        return found


def words_of(text: str) -> list[Word]:
    """Plain text to words: a blank line starts a new paragraph."""
    words: list[Word] = []
    paragraph = 0
    for block in text.replace("\r\n", "\n").split("\n\n"):
        tokens = block.split()
        if not tokens:
            continue
        words += [Word(text=t, paragraph=paragraph) for t in tokens]
        paragraph += 1
    return words
