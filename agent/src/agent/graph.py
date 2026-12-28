"""The Agent's graph: take the question in, let the model read store and draft an answer,
fill the draft's slots, check it against what was read, and only then attach it.

    start_turn -> guardrails -> generate_reply -> END
    start_turn -> propose -> END                    (a Propose button, no model)
    start_turn -> search -> start_cite_search -> ...     (a Search button, no model)
        start_cite_search -> follow_cite_search (loops) -> report_cite_search -> END
    start_turn -> outcome -> END                    (what came of a card, no model)
    start_turn -> fresh_start -> END                (Start fresh, no model)
    start_turn -> way -> END                        (a next step's button, no model)

The node a turn ends with also records what code noticed and could not handle, in the
flags log and on its traced run (record_flags.py, flags.py).

`guardrails` turns away a message nothing can be read for (blank, too long, no network)
with a fixed line; every other goes on. `generate_reply` runs the model loop (`create_agent`, tools read store), renders the draft
and checks it (grounding.py). A draft that fails goes back once with what failed; a second
failure ends with the fixed "could not answer" line. When the checked answer asks for a
search and the guard lets it through, it comes as a card, and cite searches the journals
only when the person presses Search (cite_flow.py): code starts it, follows it and writes
every sentence of what it found. The graph holds no serving code and no checkpointer;
the server supplies both. This file is wiring only: each node is in `nodes/`, and what
they share in `deps.py`.

Every node and router has a name saying what it does: LangSmith shows each as a row of
the trace, and a router that is a lambda or a `partial` has no name ("Unnamed").
"""

# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# (The edge with LangGraph: its own signatures carry Unknown, as CachePolicy[Unknown] and
# BaseCheckpointSaver[Unknown], so every add_node, compile and create_agent reads as
# partly unknown. What this file passes in and gets back is typed.)

# pyright: reportMissingTypeStubs=false
# (langgraph ships py.typed, but its namespace is shared by several distributions, so
# strict mode reports langgraph.graph as having no stubs. Its own annotations still check.)

from functools import partial
from pathlib import Path

from langchain_core.language_models import BaseChatModel
from langgraph.graph import END, START, StateGraph

from src.agent.classify import Classifier
from src.agent.deps import UNSET, Writer, make_deps
from src.agent.nodes import actions, generate_reply, guardrails, start_turn
from src.agent.nodes import cite as searching
from src.agent.record_flags import recording_flags
from src.agent.state import AgentState
from src.clients.cite_service import CiteService
from src.clients.store_client import StoreClient
from src.config import CITE_POLL_SECONDS


def build_graph(
    store: StoreClient | None = None,
    model: BaseChatModel | None = None,
    *,
    cite: CiteService | None = UNSET,
    writer: Writer = UNSET,
    cite_poll: float = CITE_POLL_SECONDS,
    flags_log: Path | None = None,
    classifier: Classifier | None = None,
):
    """The graph. Evals and tests pass a store client over a fake store, and may pass a
    scripted model, a fake cite and a proposal client; otherwise all come from the
    settings. With SEARCH=off or no CITE_CORPUS_URL no search is offered. Flags are
    written only where `flags_log` says: the served graph passes the setting, tests
    and evals keep none. With no `classifier`, no message is asked about first."""
    deps = make_deps(store, model, cite, writer, cite_poll, flags_log, classifier)

    records = partial(recording_flags, deps)

    builder = StateGraph(AgentState)
    builder.add_node("start_turn", start_turn.start_turn)
    builder.add_node("guardrails", records(guardrails.guardrails))
    builder.add_node(
        "generate_reply", records(partial(generate_reply.generate_reply, deps), takes_config=True)
    )
    builder.add_node("propose", records(partial(actions.propose, deps)))
    builder.add_node("search", records(partial(actions.search, deps)))
    builder.add_node("outcome", records(actions.outcome))
    builder.add_node("fresh_start", records(actions.fresh_start))
    builder.add_node("way", records(partial(actions.way, deps)))
    builder.add_node("start_cite_search", records(partial(searching.start_cite_search, deps)))
    builder.add_node("follow_cite_search", partial(searching.follow_cite_search, deps))
    builder.add_node("report_cite_search", records(partial(searching.report_cite_search, deps)))

    def let_through(state: AgentState) -> str:
        return END if state.get("answer") else "generate_reply"

    def search_asked(state: AgentState) -> str:
        return "start_cite_search" if state.get("cite_job") else END

    def still_searching(state: AgentState) -> str:
        return searching.still_searching(deps, state)

    builder.add_edge(START, "start_turn")
    builder.add_conditional_edges(
        "start_turn",
        start_turn.route_question,
        ["guardrails", "propose", "search", "outcome", "fresh_start", "way"],
    )
    builder.add_conditional_edges("guardrails", let_through, ["generate_reply", END])
    builder.add_conditional_edges("search", search_asked, ["start_cite_search", END])
    builder.add_conditional_edges(
        "start_cite_search",
        searching.search_started,
        {
            "start_cite_search": "start_cite_search",
            "follow_cite_search": "follow_cite_search",
            "end": END,
        },
    )
    builder.add_conditional_edges(
        "follow_cite_search", still_searching, ["follow_cite_search", "report_cite_search"]
    )
    for last in (
        "generate_reply",
        "report_cite_search",
        "propose",
        "outcome",
        "fresh_start",
        "way",
    ):
        builder.add_edge(last, END)
    # A search waits its turn and is followed one pass at a time, so its run takes many steps.
    return builder.compile(name="studio-agent").with_config(recursion_limit=2000)
