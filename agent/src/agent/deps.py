"""What the nodes share: store, the model and its loop, cite, the proposal writer, and the
reads `read` hands to `generate_reply`. Made once, when the graph is built."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol

from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel

from src.agent.loop import build_loop
from src.agent.prefetch import Prefetched
from src.cite.local import LocalCite
from src.clients import store_writer
from src.clients.cite_service import CiteService
from src.clients.store_client import StoreClient
from src.config import CITE_POLL_SECONDS, load
from src.json_types import Json

UNSET: Any = object()


class Proposes(Protocol):
    """The one way the Agent writes to store: store_writer.ProposalClient, or a test's
    stand-in. Named here so the graph can say it without importing the writer, which
    only deps and actions may."""

    def propose(self, bundle: Json) -> Json: ...


Writer = Proposes | None


@dataclass
class Deps:
    store: StoreClient
    model: Any
    # None: SEARCH=off, so the Agent offers a search and none can start.
    cite: CiteService | None
    # None: no proposal token, so Propose says the write failed.
    writer: Writer
    cite_poll: float = CITE_POLL_SECONDS
    # The model loop, with the tools: built once; a question passes its own context.
    loop: Any = None
    # Reads `read` made for a question, handed to `generate_reply` in the same process.
    prefetched: dict[str, Prefetched] = field(default_factory=dict)
    # Where flags are appended; None: kept nowhere (tests, evals).
    flags_log: Path | None = None


def make_deps(
    store: StoreClient | None = None,
    model: BaseChatModel | None = None,
    cite: CiteService | None = UNSET,
    writer: Writer = UNSET,
    cite_poll: float = CITE_POLL_SECONDS,
    flags_log: Path | None = None,
) -> Deps:
    """Evals and tests pass a store client over a fake store, and may pass a scripted
    model, a fake cite and a proposal client; otherwise all come from the settings."""
    settings = load()
    if store is None:
        store = StoreClient(settings.store_url, token=settings.store_token)
    if cite is UNSET:
        cite = LocalCite() if settings.search else None
    if writer is UNSET:
        writer = (
            store_writer.ProposalClient(settings.store_url, settings.cite_store_token)
            if settings.cite_store_token
            else None
        )
    if model is None:
        # The client retries a dropped connection, 429, 529 and 5xx with backoff.
        # Low effort: the model picks claims and code writes the words, so deep thinking
        # buys nothing here and cost most of the wait (ten sections 18.7 s to 8.1 s).
        model = init_chat_model(
            settings.model,
            max_tokens=4000,
            # An answer takes seconds; a minute means something is wrong. With the
            # client's retries a person waits at most about three minutes.
            timeout=60,
            max_retries=2,
            output_config={"effort": "low"},
        )
    return Deps(
        store=store,
        model=model,
        cite=cite,
        writer=writer,
        cite_poll=cite_poll,
        loop=build_loop(model),
        flags_log=flags_log,
    )
