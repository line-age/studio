"""What one question owns while its tools run, passed to the loop on each run."""

import threading
from collections.abc import Generator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field
from itertools import chain
from typing import Annotated, Any, Literal
from uuid import UUID

from langchain.tools import ToolRuntime
from langchain_core.messages import ToolCall, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool
from pydantic import Field

from src.answer.render import feature_name, short_id
from src.clients.store_client import Listing
from src.json_types import Json
from src.tools.handles import Handles

AlsoAsked = Annotated[
    bool,
    Field(
        description="true when the same message also asks a question: the change is made and you "
        "answer the question next."
    ),
]


After = Annotated[
    Literal["answer", "draw", "read"],
    Field(
        description="What follows this call. answer: you write the answer next, and no call "
        "can follow. draw: the person's own words ask for a chart or a table of this result "
        '("chart", "as a table", "list them with"). read: the person asks about one thing '
        'this result names ("tell me about the nearest"): you read it next, and then answer.'
    ),
]


@dataclass
class DataSet:
    """A set a tool found or read this question, kept for `show` to draw (D1): sections by
    id (read again from the section list kept for the question), or pipelines and single
    features as store gave them. `about` says what it is, in code's words."""

    kind: Literal["sections", "pipelines"]
    ids: list[str]
    about: str
    features: dict[str, Any] = field(default_factory=dict)
    # The widgets the finding tool drew of this set (W handles): a set drawn again by
    # `show` is drawn once, as the model designed it.
    drawn: list[str] = field(default_factory=lambda: list[str]())
    # Store's list of sections was cut off when it was read: there may be more.
    cut: bool = False


# The sets kept by the tool call running in this thread, while the step reporting
# watches it (`kept_by_this_call`). Parallel tool calls each run in their own thread, so
# each sees only its own.
_this_call: ContextVar[list[DataSet] | None] = ContextVar("_this_call", default=None)


@contextmanager
def kept_by_this_call() -> Generator[list[DataSet]]:
    """Collects the sets the tool call running inside it keeps, and only those."""
    mine: list[DataSet] = []
    token = _this_call.set(mine)
    try:
        yield mine
    finally:
        _this_call.reset(token)


@dataclass
class QuestionContext:
    """The tools are defined once; what a question owns travels with each run as the
    loop's context. A feature read twice in the same question is not fetched again: the
    model is told it already has it. Claims are shown by handle."""

    # Store, or store with the attached features already fetched.
    # A StoreReads (StoreClient, or Prefetched in front of one). Typed Any: pydantic reads
    # this dataclass to build each tool's schema and cannot build one for a Protocol.
    store: Any
    handles: Handles = field(default_factory=Handles)
    # The network a question is asked about, for the tools that look across it.
    network: str | None = None
    features_read: set[str] = field(default_factory=set)
    contexts_read: set[str] = field(default_factory=set)
    nearby_read: set[str] = field(default_factory=set)
    # Context reads run in parallel; one section must never take two of their places.
    lock: Any = field(default_factory=threading.Lock)
    # The question's steps (`src.agent.reply.Steps`), so the loop can say which tool runs
    # while it runs. Typed Any for the same reason as `store`.
    steps: Any = None
    asked: Any = None
    # The network's section list as store gave it, by (network, summary): read once per
    # question, however many finds and counts the model makes (plan 2026-12-14-002, 4a).
    listings: dict[tuple[str | None, bool], Listing] = field(default_factory=dict)
    # Each set a tool found or read, by its D handle, for `show` (plan 2026-12-15-001).
    data: dict[str, DataSet] = field(default_factory=dict)
    drawn: dict[str, tuple[str, str]] = field(default_factory=dict)
    # The attached things are read: a read from here on is the model's own.
    by_model: bool = False
    # A lookup said the model reads one thing it names next (`after` read).
    reads_next: bool = False

    def keep(self, data: DataSet) -> str:
        """Keep a set for `show` and give it its handle; the tool call running now
        is told it kept it (`kept_by_this_call`)."""
        handle = self.handles.data()
        with self.lock:
            self.data[handle] = data
        mine = _this_call.get()
        if mine is not None:
            mine.append(data)
        return handle

    def sections(self, network: str | None, summary: bool) -> Listing:
        """The network's section list, read from store once per question."""
        key = (network, summary)
        with self.lock:
            if not summary and (network, True) in self.listings:
                return self.listings[(network, True)]
            if key not in self.listings:
                self.listings[key] = self.store.sections(network=network, summary=summary)
            return self.listings[key]

    def resolve_feature_id(self, name: str) -> str | None:
        """Resolve a UUID or a section name backed by this question's reads."""
        name = name.strip()
        try:
            return str(UUID(name))
        except ValueError:
            pass

        with self.lock:
            listings = tuple(self.listings.values())
            sets = tuple(self.data.values())
        listed = (
            {"id": props["section_id"], "kind": "section", "label": props.get("label")}
            for listing in listings
            for row in listing.rows
            if (props := row["properties"]).get("section_id")
        )
        kept = (
            feature
            for data in sets
            for feature in data.features.values()
            if feature.get("kind") == "section"
        )
        wanted = name.casefold()
        matches: set[str] = set()
        for feature in chain(listed, kept):
            if _matches_section(wanted, feature):
                try:
                    matches.add(str(UUID(feature["id"])))
                except ValueError:
                    continue
        return next(iter(matches)) if len(matches) == 1 else None

    def fresh(self) -> "QuestionContext":
        """The same question with nothing read yet, for a try after the model failed;
        the handles stay, so C1 still means C1."""
        return QuestionContext(
            self.store, self.handles, self.network, steps=self.steps, by_model=self.by_model
        )


def _matches_section(wanted: str, feature: Json) -> bool:
    if wanted == feature_name(feature).casefold():
        return True
    code = short_id(feature["id"])
    return wanted in {code, f"section {code}", f"pipeline {code}", f"line {code}"}


def runtime_for(
    context: QuestionContext, config: RunnableConfig, tool_call_id: str | None
) -> ToolRuntime[QuestionContext, Any]:
    """The runtime the loop gives a tool, for a call made outside it."""
    return ToolRuntime(
        state={},
        context=context,
        config=config,
        stream_writer=lambda _: None,
        tool_call_id=tool_call_id,
        store=None,
    )


def run_tool(
    tool: BaseTool, call: ToolCall, context: QuestionContext, config: RunnableConfig
) -> ToolMessage:
    """Run one tool call outside the loop, as the loop would, with the question's
    context: for reading what is attached before the model starts."""
    runtime = runtime_for(context, config, call["id"])
    return tool.invoke({**call, "args": {**call["args"], "runtime": runtime}}, config)
