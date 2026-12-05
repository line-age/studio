"""Step lines for a person watching a run, on the run's custom stream.

Called from tools, the initial search and the source adapter; outside a graph run (a
script calling a step directly) it does nothing.
"""

from langgraph.config import get_stream_writer


def progress(text: str) -> None:
    try:
        get_stream_writer()({"progress": text})
    except RuntimeError:
        pass  # not inside a graph run
