"""The section graph: prepare -> agent -> finish.

prepare reads the section and asks corpus (a place kept; it searches nothing yet). The
agent searches the web, limited to the listed sources, reads pages and proposes claims.
finish settles each claim's confidence and writes what was searched.

The steps are plain functions in their own modules; this file only wires them. The
agent model comes from the runtime context (like every other dependency), so the
compiled graph is built once at import with no model client or key.
"""

# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportMissingTypeStubs=false
# (The edge with LangGraph: its own signatures carry Unknown, as CachePolicy[Unknown], so
# every add_node, compile and create_agent reads as partly unknown; and its namespace,
# shared by several distributions, reads as having no stubs. What this file passes in
# and gets back is typed.)

import time
from collections.abc import Callable
from typing import Any, cast

from langchain.agents import create_agent
from langchain.agents.middleware import (
    AgentMiddleware,
    ModelCallLimitMiddleware,
    ModelRequest,
    ModelResponse,
    ModelRetryMiddleware,
    ToolCallLimitMiddleware,
    ToolRetryMiddleware,
    wrap_model_call,
)
from langchain_anthropic.middleware import AnthropicPromptCachingMiddleware
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AnyMessage, HumanMessage
from langchain_core.outputs import ChatResult
from langgraph.config import get_config
from langgraph.graph import END, START, StateGraph
from langgraph.runtime import Runtime

from src.cite import prompts, stop, websearch
from src.cite.agent_limits import MODEL_CALLS, PAGE_READS, TOOL_CALLS, WEB_SEARCHES
from src.cite.output import build_result
from src.cite.progress import WEB, corpus_line, progress
from src.cite.schemas import CiteAgentState, CiteContext, SearchStep, SectionState
from src.cite.settings import load_sources
from src.cite.sources import corpus
from src.cite.sources.base import SourceUnavailable
from src.cite.terms import InvalidSection, load_section, search_terms
from src.cite.tools import TOOLS
from src.clients.model_errors import kind_of
from src.clients.store_client import as_object

# A paused provider turn is taken up again at most this many times in one model call.
PAUSES = 3


def prepare(state: SectionState, runtime: Runtime[CiteContext]) -> dict[str, Any]:
    ctx = runtime.context
    started = time.time()
    try:
        section = load_section(state.get("section"), ctx.vocab)
    except InvalidSection as e:
        return {"status": "invalid", "reason": str(e), "started": started}
    terms = search_terms(section, ctx.vocab)
    # Corpus is asked first, every time; today it has nothing to search.
    try:
        corpus.search(section, terms)
        asked = SearchStep(step="corpus", ran=True, years=terms.window)
    except corpus.CorpusNotAvailable as e:
        asked = SearchStep(step="corpus", ran=False, why_not=str(e))
    progress(corpus_line(asked.why_not))
    progress(WEB)
    return {
        "section": section,
        "terms": terms,
        "corpus": asked,
        "attributes": dict.fromkeys(section.attributes, "open"),
        "messages": [HumanMessage(prompts.start_message(section, terms, ctx.source.sources))],
        "status": "running",
        "started": started,
    }


def finish(state: SectionState, runtime: Runtime[CiteContext]) -> dict[str, Any]:
    return {"result": build_result(state, runtime.context).model_dump(mode="json")}


def agent(state: SectionState, runtime: Runtime[CiteContext]) -> dict[str, Any]:
    """Run the agent; if the model (or a tool) keeps failing, end the section `failed`."""
    try:
        # This run's config, stop token and all: what LangGraph would hand a node that
        # asks for it, read here because its node types have no form with both.
        # The agent reads the section's state as is: CiteAgentState shares its keys
        # (schemas.py), which LangChain's input type cannot say.
        agent_input = cast(Any, state)
        return cite_agent.invoke(agent_input, get_config(), context=runtime.context)
    except stop.Stopped:
        raise  # cancelled: the caller is gone, so there is no result to write
    except Exception as e:  # noqa: BLE001 -- one failing section must end with a reason, not crash the batch
        return {
            "status": "failed",
            "reason": f"agent stopped: {type(e).__name__}: {e}"[:500],
            "failure": kind_of(e),
        }


def _route(state: SectionState) -> str:
    return "agent" if state.get("status") == "running" else "finish"


class _ContextModel(BaseChatModel):
    """Stands in for the agent model at build time; never called."""

    @property
    def _llm_type(self) -> str:
        return "cite-context-model"

    def _generate(self, *args: Any, **kwargs: Any) -> ChatResult:
        raise RuntimeError("the agent model comes from CiteContext.agent_model")

    # Never called with a model: binding returns this stand-in, not a binding.
    def bind_tools(self, tools: Any, **kwargs: Any) -> "_ContextModel":  # pyright: ignore[reportIncompatibleMethodOverride]
        return self


@wrap_model_call
def context_model(
    request: ModelRequest[CiteContext],
    handler: Callable[[ModelRequest[CiteContext]], ModelResponse[Any]],
) -> ModelResponse[Any]:
    """The run's model, with what is left of the web searches.

    The search tool is offered with the searches still allowed, and withdrawn when
    none are. A turn the provider paused mid-search is taken up again, so the search
    it was running is not lost.
    """
    stop.check()  # a cancelled run makes no further model call
    left = WEB_SEARCHES - websearch.used(request.messages)
    tools: list[Any] = []
    for t in request.tools:
        search = as_object(t) if websearch.is_tool(t) else None
        if search is not None:
            if left <= 0:
                continue
            t = {**search, "max_uses": left}
        tools.append(t)
    request = request.override(model=request.runtime.context.agent_model, tools=tools)
    response = handler(request)
    messages = list(response.result)
    for _ in range(PAUSES):
        last = messages[-1]
        if last.response_metadata.get("stop_reason") != "pause_turn":
            break
        # A response's messages are typed BaseMessage and a request's AnyMessage: the
        # same messages, which LangChain's two types cannot say.
        so_far = cast("list[AnyMessage]", [*request.messages, *messages])
        more = handler(request.override(messages=so_far))
        messages += list(more.result)
    for search in websearch.searches(messages):
        progress(
            f"web search failed: {search.error}"
            if search.error
            else f"searching the web: {search.query} ({len(search.results)} results)"
        )
    response.result = messages
    return response


# Each middleware names its own state and context, which create_agent's types cannot
# hold in one list; the agent's own state and context are given below.
_MIDDLEWARE: list[AgentMiddleware[Any, Any, Any]] = [
    context_model,
    ModelCallLimitMiddleware(run_limit=MODEL_CALLS, exit_behavior="end"),
    ToolCallLimitMiddleware(run_limit=TOOL_CALLS, exit_behavior="end"),
    ToolCallLimitMiddleware(tool_name="read_page", run_limit=PAGE_READS, exit_behavior="continue"),
    ToolRetryMiddleware(
        tools=["read_page", "propose_claim"],
        retry_on=(SourceUnavailable,),
        on_failure="continue",
    ),
    ModelRetryMiddleware(max_retries=2, on_failure="error"),
    # Every call of a search sends the prompt, the tools and all pages read so far
    # again: cached, that repeated part is read at a tenth of the price. A model that
    # is not Anthropic's (a test's fake, OpenAI) runs uncached.
    AnthropicPromptCachingMiddleware(unsupported_model_behavior="ignore"),
]

cite_agent = create_agent(
    _ContextModel(),
    [websearch.tool([s.domain for s in load_sources()], WEB_SEARCHES), *TOOLS],
    system_prompt=prompts.AGENT,
    state_schema=CiteAgentState,
    context_schema=CiteContext,
    middleware=_MIDDLEWARE,
    name="agent",
)

builder = StateGraph(SectionState, context_schema=CiteContext)
builder.add_node("prepare", prepare)
builder.add_node("agent", agent)
builder.add_node("finish", finish)
builder.add_edge(START, "prepare")
builder.add_conditional_edges("prepare", _route, ["agent", "finish"])
builder.add_edge("agent", "finish")
builder.add_edge("finish", END)
graph = builder.compile()
