"""What the served graph streams to Studio: the module `langgraph.json` names, on an
invented world with a scripted model."""

import asyncio
import importlib
import runpy
from typing import cast

import pytest

import src.agent.graph
from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.agent.state import AgentState
from src.config import ROOT
from tests.support import scripted, studio_message


def test_the_steps_of_an_answer_reach_the_stream_studio_follows(monkeypatch):
    monkeypatch.setenv("AGENT_TRACING", "false")
    monkeypatch.setenv("AGENT_FLAGS_LOG", "off")
    served = importlib.import_module("graph")
    model = scripted({"statements": [{"kind": "greeting", "text": "", "refs": []}]})
    graph = build_graph(
        store=FakeStore(load_world("small")).client(), model=model, cite=None, writer=None
    )

    async def steps() -> list[str]:
        asked = {"messages": [studio_message("Hello", {"words": "Hello"}, id="q1")]}
        run = await graph.astream_events(
            cast(AgentState, asked), version="v3", transformers=served.stream_transformers()
        )
        async with run:
            sent = [e["params"]["data"] async for e in run if e["method"] == "custom"]
        return [data["steps"][-1]["text"] for data in sent]

    assert asyncio.run(steps())[0] == "Reading the data"


@pytest.mark.parametrize(("key", "asked"), [("", False), ("invented", True)])
def test_the_small_model_is_asked_only_where_the_agent_has_its_key(monkeypatch, key, asked):
    monkeypatch.setenv("AGENT_TRACING", "false")
    monkeypatch.setenv("AGENT_FLAGS_LOG", "off")
    monkeypatch.setenv("AGENT_OPENAI_API_KEY", key)
    built = {}
    monkeypatch.setattr(src.agent.graph, "build_graph", lambda **given: built.update(given))
    runpy.run_path(str(ROOT / "graph.py"))
    assert (built["classifier"] is not None) is asked
