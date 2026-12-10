"""Shared offline setup for the test suite."""

import json
import socket
from contextlib import contextmanager
from pathlib import Path
from typing import Literal
from unittest.mock import patch

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.runnables import RunnableLambda
from langsmith import tracing_context

from src.cite.schemas import Budget, CiteContext, JudgeVerdict

Verdict = Literal["supports", "does_not_support", "unclear"]
from src.cite.settings import FIXTURE_WEB, load_confidence, load_sources, load_vocab
from src.cite.sources.web import WebSource

SAMPLES = Path(__file__).resolve().parent / "samples"

IA = "https://archive.org/details/"
DEC_14 = IA + "sim_oil-gas-journal_1939-12-14_38_31"
OCT_26 = IA + "sim_oil-gas-journal_1939-10-26_38_24"
JUL_25 = IA + "sim_oil-gas-journal_1940-07-25_39_11"
DEC_14_QUOTE = (
    "The Illinois Pipe Line Co. is laying a 10-in. line from Sandoval to Patoka, "
    "in southern Illinois, which will tie into its 12-in. line from Patoka to Vandalia."
)


@contextmanager
def offline():
    """Disable tracing and refuse network: tests never leave this machine."""
    connect = socket.socket.connect

    def guarded(sock, address):
        host = address[0] if isinstance(address, tuple) else address
        if isinstance(sock.family, int) and sock.family == socket.AF_UNIX:
            return connect(sock, address)
        raise AssertionError(
            f"Refused connection to {host}: tests never leave this machine. "
            "Use the fixture corpus or a fake."
        )

    with tracing_context(enabled=False), patch("socket.socket.connect", guarded):
        yield


def fixture_source(**kwargs) -> WebSource:
    """The recorded documents only: nothing is fetched."""
    return WebSource(load_sources(), FIXTURE_WEB, offline=True, **kwargs)


VOCAB = load_vocab()


def section(**overrides) -> dict:
    """The Sandoval -> Patoka sample section (samples/p001.json)."""
    raw = json.loads((SAMPLES / "p001.json").read_text())["section"]
    return {**raw, **overrides}


def judge_says(
    verdicts: dict[tuple[str, str], Verdict] | None = None, default: Verdict = "supports"
):
    """A judge answering per (attribute, value): {("Size", "12-in."): "does_not_support"}."""
    verdicts = verdicts or {}

    def answer(messages):
        text = messages[-1].content
        for (attribute, value), verdict in verdicts.items():
            if f"Claim: {attribute} = {value}\n" in text:
                return JudgeVerdict(verdict=verdict, reason=f"fake judge: {verdict}")
        return JudgeVerdict(verdict=default, reason=f"fake judge: {default}")

    return RunnableLambda(answer)


class ScriptedModel(GenericFakeChatModel):
    """GenericFakeChatModel that accepts tools, for scripting create_agent."""

    def bind_tools(self, tools, **kwargs):
        return self


def web_search(query: str, *urls: str, then=(), error: str = "", n: int = 0) -> AIMessage:
    """A model message holding one web search and what the provider returned for it,
    as the provider writes them into the message, followed by the tool calls in
    `then` (as a real turn goes: search, then open a result)."""
    use = f"srvtoolu_{n}_{len(query)}"
    content = (
        {"type": "web_search_tool_result_error", "error_code": error}
        if error
        else [{"type": "web_search_result", "url": u, "title": u.rsplit("/", 1)[-1]} for u in urls]
    )
    calls = [
        {"name": name, "args": args, "id": f"search-{n}-{i}"} for i, (name, args) in enumerate(then)
    ]
    return AIMessage(
        [
            {"type": "server_tool_use", "id": use, "name": "web_search",
             "input": {"query": query}},
            {"type": "web_search_tool_result", "tool_use_id": use, "content": content},
        ],
        tool_calls=calls,
    )  # fmt: skip


def scripted(*steps) -> ScriptedModel:
    """Each step is a list of (tool name, args) calls, a ready message (a web search),
    or a final text answer."""
    messages = []
    for n, step in enumerate(steps):
        if isinstance(step, AIMessage):
            messages.append(step)
        elif isinstance(step, str):
            messages.append(AIMessage(step))
        else:
            calls = [
                {"name": name, "args": args, "id": f"call-{n}-{i}"}
                for i, (name, args) in enumerate(step)
            ]
            messages.append(AIMessage("", tool_calls=calls))
    return ScriptedModel(messages=iter(messages))


def context(agent_model, judge=None, **budget) -> CiteContext:
    return CiteContext(
        agent_model=agent_model,
        judge=judge or judge_says(),
        source=fixture_source(),
        vocab=VOCAB,
        confidence=load_confidence(),
        budget=Budget(**budget),
        models={"agent": "scripted", "judge": "fake", "source": "fixtures"},
    )
