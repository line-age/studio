"""The section graph: prepare -> agent -> finish.

prepare reads the section and asks corpus which journal pages mention it. The agent
opens those pages and proposes claims; with web search on, it also searches the web,
limited to the listed sources.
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
    wrap_tool_call,
)
from langchain_anthropic.middleware import AnthropicPromptCachingMiddleware
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AnyMessage, HumanMessage, ToolMessage
from langchain_core.outputs import ChatResult
from langgraph.config import get_config
from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt.tool_node import ToolCallRequest
from langgraph.runtime import Runtime
from langgraph.types import Command

from src.cite import prompts, stop, websearch
from src.cite.agent_limits import (
    JOURNAL_QUERIES,
    MODEL_CALLS,
    PAGE_READS,
    TOOL_CALLS,
    WEB_SEARCHES,
)
from src.cite.confidence import years_that_fit
from src.cite.output import build_result
from src.cite.progress import WEB, corpus_line, journals_matched, progress
from src.cite.schemas import (
    CiteAgentState,
    CiteContext,
    NotRead,
    SearchStep,
    SearchTerms,
    SectionState,
    short_id,
)
from src.cite.settings import load_sources
from src.cite.sources.base import SourceUnavailable
from src.cite.sources.corpus import CorpusSource, CorpusUnreachable
from src.cite.terms import InvalidSection, load_section, search_terms
from src.cite.tools import TOOLS
from src.clients.model_errors import kind_of
from src.clients.store_client import as_object
from src.json_types import Json

# A paused provider turn is taken up again at most this many times in one model call.
PAUSES = 3


def prepare(state: SectionState, runtime: Runtime[CiteContext]) -> Json:
    ctx = runtime.context
    started = time.time()
    try:
        section = load_section(state.get("section"), ctx.vocab)
    except InvalidSection as e:
        return {"status": "invalid", "reason": str(e), "started": started}
    terms = search_terms(section, ctx.vocab)
    asked = ask_corpus(ctx.corpus, terms)
    progress(corpus_line(asked.why_not, len(asked.page_leads)))
    if asked.passages is not None:
        journals_matched(asked.passages, len(asked.page_leads), asked.strength, asked.empty)
    if ctx.web_search:
        progress(WEB)
    elif not asked.ran:
        # Nothing can be searched: that is a failure, never "not found".
        if ctx.corpus is None:
            why = "our journals are not set up (CITE_CORPUS_URL)"
        elif asked.errors:
            why = "our journals could not be reached"
        else:
            why = asked.why_not
        return {
            "section": section,
            "terms": terms,
            "corpus": asked,
            "status": "failed",
            "reason": f"{why} and web search is off",
            "started": started,
        }
    return {
        "section": section,
        "terms": terms,
        "corpus": asked,
        "attributes": dict.fromkeys(section.attributes, "open"),
        "messages": [
            HumanMessage(
                prompts.start_message(
                    section, terms, asked, ctx.source.sources if ctx.web_search else []
                )
            )
        ],
        "status": "running",
        "started": started,
    }


def ask_corpus(corpus: CorpusSource | None, terms: SearchTerms) -> SearchStep:
    """Corpus is asked first, every time; what came of it is part of every result."""
    if corpus is None:
        return SearchStep(step="corpus", ran=False, why_not="not available yet")
    if not terms.names and not terms.places:
        return SearchStep(
            step="corpus", ran=False, why_not="the section has no name or place to look for"
        )
    years = years_that_fit(terms)
    try:
        found = corpus.search(terms)
    except CorpusUnreachable as e:
        return SearchStep(
            step="corpus",
            ran=False,
            why_not=f"could not be reached: {e}",
            years=years,
            errors=[str(e)],
        )
    return SearchStep(
        step="corpus",
        ran=True,
        years=years,
        page_leads=found.leads,
        passages=found.passages,
        asked=found.asked,
        strength=found.strength,
        empty=found.empty,
    )


def finish(state: SectionState, runtime: Runtime[CiteContext]) -> Json:
    return {"result": build_result(state, runtime.context).model_dump(mode="json")}


def agent(state: SectionState, runtime: Runtime[CiteContext]) -> Json:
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


def _route(state: SectionState, runtime: Runtime[CiteContext]) -> str:
    if state.get("status") != "running":
        return "finish"
    # With no page to open and no web to search, the model has nothing to do.
    listed = state["corpus"].page_leads if "corpus" in state else []
    return "agent" if listed or runtime.context.web_search else "finish"


class _ContextModel(BaseChatModel):
    """Stands in for the agent model at build time; never called."""

    @property
    def _llm_type(self) -> str:
        return "cite-context-model"

    def _generate(self, *args: Any, **kwargs: Any) -> ChatResult:
        raise RuntimeError("the agent model comes from CiteContext.agent_model")

    def bind_tools(self, tools: object, **kwargs: Any) -> "_ContextModel":
        # Never called with a model: binding returns this stand-in.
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
            if left <= 0 or not request.runtime.context.web_search:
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


@wrap_tool_call
def keep_outages(
    request: ToolCallRequest,
    handler: Callable[[ToolCallRequest], ToolMessage | Command[Any]],
) -> ToolMessage | Command[Any]:
    """A page whose source still does not answer after the retries is kept as not read,
    so an outage is never reported as "not found"."""
    try:
        return handler(request)
    except SourceUnavailable as e:
        url = str(request.tool_call["args"].get("url", ""))
        ctx = cast(CiteContext, request.runtime.context)
        listed = ctx.source.source_for(url)
        progress(f"could not read {url}: {e}")
        missed = NotRead(
            id=f"{short_id(url)}:unavailable",  # beside a refusal of the same page
            url=url,
            source=listed.domain if listed else "",
            reason=str(e),
            unavailable=True,
        )
        reply = ToolMessage(f"Cannot be read now: {e}", tool_call_id=request.tool_call["id"])
        return Command(update={"not_read": [missed], "messages": [reply]})


# Each middleware names its own state and context, which create_agent's types cannot
# hold in one list; the agent's own state and context are given below.
_MIDDLEWARE: list[AgentMiddleware[Any, Any, Any]] = [
    context_model,
    ModelCallLimitMiddleware(run_limit=MODEL_CALLS, exit_behavior="end"),
    ToolCallLimitMiddleware(run_limit=TOOL_CALLS, exit_behavior="end"),
    ToolCallLimitMiddleware(tool_name="read_page", run_limit=PAGE_READS, exit_behavior="continue"),
    ToolCallLimitMiddleware(
        tool_name="search_journals", run_limit=JOURNAL_QUERIES, exit_behavior="continue"
    ),
    keep_outages,
    ToolRetryMiddleware(
        tools=["read_page", "propose_claim"],
        retry_on=(SourceUnavailable,),
        on_failure="error",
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
