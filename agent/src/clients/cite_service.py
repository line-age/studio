"""What the graph needs of a search: start one for one section, follow it, stop it.

A search takes minutes, so it runs in a background thread of this process. The graph
polls it (`follow_cite_search`), and each poll counts as a touch: when nothing has touched a
search for `IDLE_SECONDS` (Studio's Stop ended the graph's run), the search is
cancelled. One search runs at a time: the engine's caches are not locked, and the chat
is one shared thread anyway.
"""

import threading
import time
import uuid
from collections.abc import Callable
from typing import Any, Protocol

IDLE_SECONDS = 15.0
# A search that has not finished after this long is cancelled and reported as failed.
MAX_SECONDS = 20 * 60


class CiteBusy(Exception):
    """A search is already running."""


class CiteRun(Protocol):
    id: str

    def touch(self) -> None: ...
    def take_lines(self) -> list[str]: ...
    def done(self) -> bool: ...
    def result(self) -> dict[str, Any] | None: ...
    def error(self) -> str | None: ...
    def cancel(self) -> None: ...


class CiteService(Protocol):
    def start(self, section: dict[str, Any]) -> CiteRun: ...
    def get(self, run_id: str) -> CiteRun | None: ...


class Run:
    """One search: its lines as they come, then its result or why there is none."""

    def __init__(self, release: Callable[[], None]) -> None:
        self.id = str(uuid.uuid4())
        self._release = release
        self._lock = threading.Lock()
        self._lines: list[str] = []
        self._result: dict[str, Any] | None = None
        self._error: str | None = None
        self._done = threading.Event()
        # Set by `cancel`; the engine reads it as its stop event.
        self.stop_event = threading.Event()
        self._touched = time.monotonic()
        self._started = time.monotonic()

    def touch(self) -> None:
        self._touched = time.monotonic()

    def idle(self, idle_seconds: float) -> bool:
        now = time.monotonic()
        return now - self._touched > idle_seconds or now - self._started > MAX_SECONDS

    def take_lines(self) -> list[str]:
        with self._lock:
            lines, self._lines = self._lines, []
        return lines

    def add_line(self, line: str) -> None:
        with self._lock:
            self._lines.append(line)

    def done(self) -> bool:
        return self._done.is_set()

    def result(self) -> dict[str, Any] | None:
        return self._result

    def error(self) -> str | None:
        return self._error

    def cancel(self) -> None:
        self.stop_event.set()

    @property
    def cancelled(self) -> bool:
        return self.stop_event.is_set()

    def finish(self, result: dict[str, Any] | None, error: str | None) -> None:
        if not self._done.is_set():
            self._result, self._error = result, error
            self._done.set()
            self._release()


def watch(run: Run, idle_seconds: float, on_cancel: Callable[[], None] = lambda: None) -> None:
    """Cancel a search when nothing follows it any more. Runs in its own thread."""
    while not run.done():
        if run.cancelled or run.idle(idle_seconds):
            run.cancel()
            on_cancel()
            return
        time.sleep(0.5)
