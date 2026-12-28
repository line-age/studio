"""The search, run in this process: cite's graph (`src/cite`) in a worker thread.

Every search started here reads our journals only: web search is off, whatever context it
is given. Nothing Studio sends can turn it on.

The graph follows it through `cite_service.py`: lines as they come, then the result. A stop reaches the engine through its stop event, which it
checks before each model call. The models and the sources are made once, on the
first search, never at import: the service starts with no key.

The engine is never traced, whatever AGENT_TRACING says: as a service of its own it
always ran with tracing off, and a search reads what store holds about a section.
"""

# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# (The edge with LangGraph and LangSmith: their stream and tracing_context carry Unknown
# in their own signatures. What is read from them is checked by as_object.)

import dataclasses
import json
import logging
import threading
from collections.abc import Callable
from contextlib import ExitStack

from langsmith import tracing_context

from src.cite import stop
from src.cite.graph import graph as cite_graph
from src.cite.schemas import CiteContext
from src.clients.cite_service import IDLE_SECONDS, CiteBusy, Run, watch
from src.clients.model_errors import kind_of
from src.clients.store_client import as_object
from src.json_types import Json

log = logging.getLogger(__name__)

# Enough steps for a whole agent loop within the engine's own call limits.
RECURSION_LIMIT = 200
# Searches kept to be read. The next one may start before the chat that asked for the
# last has read what it found: that chat still finds it here.
KEPT_RUNS = 20


def _real_context() -> Callable[[], CiteContext]:
    from src.cite.models import cite_session

    session = ExitStack()

    def make() -> CiteContext:
        return session.enter_context(cite_session())

    return make


class LocalCite:
    """`context` makes the engine's CiteContext; tests pass one with scripted models."""

    def __init__(
        self,
        context: Callable[[], CiteContext] | None = None,
        *,
        idle_seconds: float = IDLE_SECONDS,
    ) -> None:
        self._make_context = context or _real_context()
        self._context: CiteContext | None = None
        self.idle_seconds = idle_seconds
        self._busy = threading.Lock()
        self._runs: dict[str, Run] = {}

    def get(self, run_id: str) -> Run | None:
        return self._runs.get(run_id)

    def start(self, section: Json) -> Run:
        if not self._busy.acquire(blocking=False):
            raise CiteBusy("a search is already running")
        run = Run(self._busy.release)
        # A new dict each time: another chat may be reading the old one.
        self._runs = dict([*self._runs.items(), (run.id, run)][-KEPT_RUNS:])
        # What the engine checks before each model call; set once the run is cancelled.
        engine_stop = threading.Event()
        threading.Thread(target=self._follow, args=(run, section, engine_stop), daemon=True).start()
        threading.Thread(
            target=watch, args=(run, self.idle_seconds, engine_stop.set), daemon=True
        ).start()
        return run

    def _follow(self, run: Run, section: Json, engine_stop: threading.Event) -> None:
        result, error = None, None
        try:
            if self._context is None:
                self._context = dataclasses.replace(self._make_context(), web_search=False)
            with tracing_context(enabled=False), stop.stop_token(engine_stop) as (token, _):
                config = stop.with_token(
                    {"recursion_limit": RECURSION_LIMIT, "run_name": "cite"}, token
                )
                for mode, chunk in cite_graph.stream(
                    {"section": section},
                    config,
                    context=self._context,
                    stream_mode=["custom", "values"],
                ):
                    if run.cancelled:
                        break
                    data = as_object(chunk)
                    if data is None:
                        continue
                    if mode == "custom":
                        if data.get("progress"):
                            run.add_line(str(data["progress"]))
                        elif (counts := as_object(data.get("journals"))) is not None:
                            run.set_matched(counts)
                    elif (found := as_object(data.get("result"))) is not None:
                        result = found
            if result is not None:
                # What the search cost, as the engine counts it: kept in the log, so a
                # run's price is known and not guessed.
                log.info("cite cost: %s", json.dumps(result.get("cost")))
        except stop.Stopped:
            pass  # recorded as stopped below
        except Exception as exc:  # noqa: BLE001 - any failure ends the search with a reason
            kind = kind_of(exc)
            error = kind if kind != "other" else f"cite failed ({type(exc).__name__})"
            log.warning("cite failed: %s", type(exc).__name__)
        finally:
            if run.cancelled:
                result, error = None, "stopped"
            elif result is None and error is None:
                error = "cite ended without a result"
            run.finish(result, error)
