"""Step lines for a person watching a run, on the run's custom stream.

Called from tools, the initial search and the source adapter; outside a graph run (a
script calling a step directly) it does nothing.
"""

from langgraph.config import get_stream_writer

from src.json_types import Json

# The line that opens a search, and the one after it when the web is searched too.
# The web search runs inside a model call and its own lines come only when that call
# returns, so the second line says the web search has begun: without it the corpus line
# would read as the step still going on.
CORPUS = "Our corpus of the journals: {}"
WEB = "Searching the web, our sources only"


def corpus_line(why_not: str, listed: int = 0) -> str:
    return CORPUS.format(why_not or f"searched, {listed} page{'' if listed == 1 else 's'} listed")


def progress(text: str) -> None:
    _send({"progress": text})


def journals_matched(passages: int, listed: int) -> None:
    """What corpus matched, as counts, for a person watching the search."""
    _send({"journals": {"passages": passages, "listed": listed}})


def _send(event: Json) -> None:
    try:
        get_stream_writer()(event)
    except RuntimeError:
        pass  # not inside a graph run
