"""The model loop: built once, when the graph is; each question passes its own context."""

# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# pyright: reportMissingTypeStubs=false
# (The edge with LangGraph: its own signatures carry Unknown, as CachePolicy[Unknown] and
# BaseCheckpointSaver[Unknown], so every add_node, compile and create_agent reads as
# partly unknown. What this file passes in and gets back is typed.)

from typing import Any

from langchain.agents import create_agent
from langchain.agents.middleware import AgentMiddleware
from langchain.agents.structured_output import ProviderStrategy
from langchain_core.language_models import BaseChatModel
from langgraph.graph.state import CompiledStateGraph

from src.agent.classify import classify
from src.agent.progress import step_middleware
from src.answer.schemas import Draft
from src.middleware.limits import loop_middleware, read_once
from src.prompts.system import SYSTEM
from src.tools import TOOLS
from src.tools.question import QuestionContext


def _middleware() -> list[AgentMiddleware[Any, Any, Any]]:
    return [*loop_middleware(), *step_middleware(), read_once, classify]


def build_loop(model: BaseChatModel) -> CompiledStateGraph[Any, QuestionContext, Any, Any]:
    return create_agent(
        model,
        tools=TOOLS,
        system_prompt=SYSTEM,
        response_format=ProviderStrategy(Draft),
        middleware=_middleware(),
        context_schema=QuestionContext,
        name="studio-agent-loop",
    )
