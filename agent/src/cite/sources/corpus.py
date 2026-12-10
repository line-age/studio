"""The place kept for corpus, our own index of the journals. It searches nothing yet.

Every run asks it first and records the answer, so a result always says that corpus was
not searched and why.
"""

from src.cite.schemas import SearchTerms, Section
from src.cite.sources.base import Doc


class CorpusNotAvailable(Exception):
    """Corpus search cannot be used; the message is shown to the person as it is."""


def search(section: Section, terms: SearchTerms) -> list[Doc]:
    # TODO(corpus): when the corpus team ships search, implement here. Ask it for
    # passages about the section (name, places, years), return them as documents the
    # agent reads before the web step, and record the step as ran. Until then nothing
    # is searched and the result says so.
    raise CorpusNotAvailable("not available yet")
