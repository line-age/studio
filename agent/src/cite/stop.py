"""Stop a run that its caller cancelled.

The Agent Server cancels a run by cancelling its asyncio task, but the agent loop and
searches run in worker threads that a task cancel never reaches: without this, a
cancelled run kept calling the model and downloading issues. `stoppable` gives each run
a stop token in its config (`configurable`), which LangGraph hands to every node and
tool, in whatever task or thread they run; the token names an event in this process,
set when the caller cancels or goes away, and `check` raises between model calls and
between issues.

Why a token in the config: the server reads each step of a run in a task of its own,
so a context variable set in the first step is gone in the next; and the config is
saved with each checkpoint, so it may hold only what can be pickled (an event cannot).
"""

import threading
import uuid
from collections.abc import AsyncIterator, Callable, Generator
from contextlib import contextmanager
from typing import Any

from langchain_core.runnables import RunnableConfig
from langgraph.config import get_config

KEY = "cite_stop"
_events: dict[str, threading.Event] = {}
_lock = threading.Lock()


class Stopped(Exception):
    """The caller cancelled the run."""


def check() -> None:
    try:
        token = get_config().get("configurable", {}).get(KEY)
    except RuntimeError:
        return  # outside a graph run (a script calling a step directly)
    with _lock:
        event = _events.get(token) if isinstance(token, str) else None
    if event is not None and event.is_set():
        raise Stopped("the run was cancelled")


@contextmanager
def stop_token(
    event: threading.Event | None = None,
) -> Generator[tuple[str, threading.Event]]:
    """A stop token and its event, registered while the block runs; set when it ends,
    so worker threads still finishing a step stop before their next model call."""
    token, event = str(uuid.uuid4()), event or threading.Event()
    with _lock:
        _events[token] = event
    try:
        yield token, event
    finally:
        event.set()
        # Kept a while for worker threads still finishing a step; dropped with the next
        # runs, so the registry never grows.
        with _lock:
            for old in [t for t, e in _events.items() if e.is_set() and t != token]:
                del _events[old]


def with_token(config: RunnableConfig | None, token: str) -> RunnableConfig:
    """`config` with the stop token in its `configurable`."""
    out = RunnableConfig(**(config or {}))
    out["configurable"] = {**(out.get("configurable") or {}), KEY: token}
    return out


async def stoppable(
    astream: Callable[..., AsyncIterator[Any]],
    input: object,
    config: RunnableConfig | None = None,
    **kwargs: Any,
) -> AsyncIterator[Any]:
    """Run `astream(input, config, **kwargs)` with a stop token in its config; a
    cancelled or abandoned stream sets its event."""
    with stop_token() as (token, _):
        async for chunk in astream(input, with_token(config, token), **kwargs):
            yield chunk
