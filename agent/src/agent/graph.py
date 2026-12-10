"""The Agent's graph: take the question in, let the model read store and draft an answer,
fill the draft's slots, check it against what was read, and only then attach it.

    take_question -> read -> answer -> END
        answer -> start_cite_search -> follow_cite_search (loops) -> report_cite_search -> END
    take_question -> propose -> END                    (a Propose button, no model)
    take_question -> search -> start_cite_search -> ...     (a Search button, no model)
    take_question -> outcome -> END                    (what came of a card, no model)
    take_question -> fresh_start -> END                (Start fresh, no model)

Every turn's last node is note_flags (in place of END above): what code noticed and
could not handle, written to the flags log and the traced run (flags.py).

`answer` runs the model loop (`create_agent`, tools read store), renders the draft and
checks it (grounding.py). A draft that fails goes back once with what failed; a second
failure ends with the fixed "could not answer" line. When the checked answer asks for a
search and the guard lets it through, cite searches the journals (cite_flow.py): code
starts it, follows it and writes every sentence of what it found. The graph holds no
serving code and no checkpointer; the server supplies both. This file is wiring only:
each node is in `nodes/`, and what they share in `deps.py`.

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

from src.agent.deps import UNSET, Writer, make_deps
from src.agent.nodes import actions, answer, note_flags, read, take_question
from src.agent.nodes import cite as searching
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
):
    """The graph. Evals and tests pass a store client over a fake store, and may pass a
    scripted model, a fake cite and a proposal client; otherwise all come from the
    settings. With SEARCH=off the Agent offers a search and none can start. Flags are
    written only where `flags_log` says: the served graph passes the setting, tests
    and evals keep none."""
    deps = make_deps(store, model, cite, writer, cite_poll, flags_log)

    builder = StateGraph(AgentState)
    builder.add_node("take_question", take_question.take_question)
    builder.add_node("read", partial(read.read, deps))
    builder.add_node("answer", partial(answer.answer, deps))
    builder.add_node("propose", partial(actions.propose, deps))
    builder.add_node("search", partial(actions.search, deps))
    builder.add_node("outcome", actions.outcome)
    builder.add_node("fresh_start", actions.fresh_start)
    builder.add_node("way", partial(actions.way, deps))
    builder.add_node("start_cite_search", partial(searching.start_cite_search, deps))
    builder.add_node("follow_cite_search", partial(searching.follow_cite_search, deps))
    builder.add_node("report_cite_search", partial(searching.report_cite_search, deps))
    builder.add_node("note_flags", partial(note_flags.note_flags, deps))

    def search_asked(state: AgentState) -> str:
        return "start_cite_search" if state.get("cite_job") else "note_flags"

    def search_started(state: AgentState) -> str:
        return "follow_cite_search" if state.get("cite_job") else "note_flags"

    def still_searching(state: AgentState) -> str:
        return searching.still_searching(deps, state)

    builder.add_edge(START, "take_question")
    builder.add_conditional_edges(
        "take_question",
        take_question.route_question,
        ["read", "propose", "search", "outcome", "fresh_start", "way"],
    )
    builder.add_edge("read", "answer")
    builder.add_conditional_edges("answer", search_asked, ["start_cite_search", "note_flags"])
    builder.add_conditional_edges("search", search_asked, ["start_cite_search", "note_flags"])
    builder.add_conditional_edges(
        "start_cite_search", search_started, ["follow_cite_search", "note_flags"]
    )
    builder.add_conditional_edges(
        "follow_cite_search", still_searching, ["follow_cite_search", "report_cite_search"]
    )
    # Every turn ends by noting what code could not handle (flags.py).
    for last in ("report_cite_search", "propose", "outcome", "fresh_start", "way"):
        builder.add_edge(last, "note_flags")
    builder.add_edge("note_flags", END)
    # A search is followed one pass at a time, so its run takes many steps.
    return builder.compile(name="studio-agent").with_config(recursion_limit=1000)
