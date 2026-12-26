"""Is this message about our app? A small, fast model is asked while the answering model
makes its first call, so a person waits for it only when it is the slower of the two. Only
a sure no turns the message away, with a fixed line; not sure, a failure or no answer in
time lets it through, and the answering model still refuses what it should.

A `Classifier` is one model provider's way to answer; another model is another one. It
lives in `src/agent`, as the layers have it, and is passed to `build_graph`. It sets its own short timeout with no retry: a message stops waiting
after `CLASSIFY_SECONDS`, the call does not."""

import logging
import threading
import time
from collections.abc import Callable
from concurrent.futures import Future
from contextvars import copy_context
from dataclasses import dataclass

from langchain.agents.middleware import ModelRequest, ModelResponse, wrap_model_call
from langchain_core.messages import AIMessage

from src.config import CLASSIFY_SECONDS

_log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Message:
    """What the person sent and has on the screen, never what the Agent read or answered:
    this may go to another company than the answering model's. A message Studio drafted
    and the person sent is theirs, and can name a section's code or towns."""

    words: str
    network: str | None
    attached: list[str]
    steers_a_search: bool
    screen: str
    recent: list[str]


@dataclass(frozen=True)
class Verdict:
    relevant: bool
    sure: bool


Classifier = Callable[[Message], Verdict]


def _beside[Out](work: Callable[[], Out]) -> Future[Out]:
    """`work` in a thread of its own, with this one's context (the run it streams and
    traces to). A daemon: one nobody waits for any more never holds the service open."""
    future: Future[Out] = Future()

    def run() -> None:
        try:
            future.set_result(work())
        except BaseException as error:  # noqa: BLE001 - raised where the result is read
            future.set_exception(error)

    threading.Thread(target=copy_context().run, args=(run,), daemon=True).start()
    return future


class Asked:
    """One question's verdict: asked for once, whatever the loop is run again for."""

    def __init__(self, classifier: Classifier, message: Message) -> None:
        self._until = time.monotonic() + CLASSIFY_SECONDS
        self._verdict = _beside(lambda: classifier(message))
        self.turned_away: bool | None = None

    def wait(self) -> bool:
        try:
            verdict = self._verdict.result(max(0.0, self._until - time.monotonic()))
            self.turned_away = verdict.sure and not verdict.relevant
        except Exception as error:  # noqa: BLE001 - any failure lets the message through
            _log.warning("classify gave no verdict: %s", type(error).__name__)
            self.turned_away = False
        return self.turned_away


@wrap_model_call
def classify(
    request: ModelRequest, handler: Callable[[ModelRequest], ModelResponse]
) -> ModelResponse:
    """Beside the first model call only. On a sure no that call is not waited for, and the
    empty message ends the loop. Innermost of the middleware: what is dropped is the model's
    call alone, and nothing it plans is told to Studio."""
    asked = getattr(request.runtime.context, "asked", None)
    if not isinstance(asked, Asked) or asked.turned_away is not None:
        return handler(request)
    response = _beside(lambda: handler(request))
    if asked.wait():
        return ModelResponse(result=[AIMessage("")])
    return response.result()
