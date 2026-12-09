"""A search pressed in the chat runs cite's engine in this process: the real graph on
both sides, the engine's model scripted and its pages the recorded ones. No network,
no key."""

import time

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from evals.world import load_world
from src.agent.graph import build_graph
from src.clients.cite_local import LocalCite
from tests.cite import support as cite
from tests.support import scripted as scripted_agent
from tests.unit.test_cite import Chat, offered, request

GOOD = {
    "url": cite.DEC_14,
    "quote": cite.DEC_14_QUOTE,
    "claims": [{"attribute": "Ownership", "value": "Illinois Pipe Line Co."}],
}


@pytest.fixture
def world():
    return load_world("small")


class LiveChat(Chat):
    """A chat whose wait for the search sleeps a little, as the service's does, since
    the engine runs in its own thread for real."""

    def __init__(self, world, *steps, cite) -> None:
        super().__init__(world, *steps, cite=cite)
        self.graph = build_graph(
            store=self.store.client(),
            model=scripted_agent(*steps),
            cite=cite,
            writer=self.writer,
            cite_poll=0.2,
        )
        self.graph.checkpointer = InMemorySaver()


def engine(*steps):
    return LocalCite(lambda: cite.context(cite.scripted(*steps)))


def press(chat, world):
    s01 = world["codes"]["s01"]
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01], press=False)
    offer = offered(out)["search"]["id"]
    return chat.ask("Search", action={"kind": "search", "offer": offer}, press=False)


def test_a_search_runs_the_engine_here_and_shows_its_lines_and_what_it_found(world):
    chat = LiveChat(
        world,
        request(world["codes"]["s01"], places=["Sampleton"]),
        cite=engine([("propose_claim", GOOD)], "Done."),
    )
    out = press(chat, world)
    steps = [s["text"] for s in out["steps"] if s.get("by") == "cite"]
    assert steps[:3] == [
        "Searching our sources",
        "Our corpus of the journals: not available yet",
        "Searching the web, our sources only",
    ]
    found = [s for s in out["answer"]["statements"] if s["kind"] in ("finding", "lead")]
    assert [s["finding"]["value"] for s in found] == ["Illinois Pipe Line Co."]
    assert "Sandoval to Patoka" in found[0]["finding"]["quote"]
    assert out["cite"]["runs"][-1]["outcome"] == f"found {found[0]['finding']['handle']}"


def test_an_engine_that_cannot_start_ends_the_search_as_failed(world):
    def no_key():
        raise RuntimeError("no API key")

    chat = LiveChat(
        world, request(world["codes"]["s01"], places=["Sampleton"]), cite=LocalCite(no_key)
    )
    out = press(chat, world)
    searched = [s["text"] for s in out["answer"]["statements"] if s["kind"] == "searched"]
    assert searched == ["The search could not finish. Nothing was found and nothing was written."]


def test_a_search_nobody_follows_stops_before_the_engines_next_model_call():
    calls = []

    class Slow(cite.ScriptedModel):
        def _generate(self, *args, **kwargs):
            calls.append(1)
            time.sleep(0.3)
            return super()._generate(*args, **kwargs)

    read = [("read_page", {"url": cite.DEC_14, "find": ["Sandoval"]})]
    service = LocalCite(
        lambda: cite.context(Slow(messages=iter(cite.scripted(*[read] * 9).messages))),
        idle_seconds=0.2,
    )
    run = service.start(cite.section())
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline
        time.sleep(0.05)
    assert run.error() == "stopped" and run.result() is None
    assert len(calls) <= 2


def test_the_engine_is_never_traced_even_when_the_agent_is(monkeypatch):
    from langsmith.utils import tracing_is_enabled

    from src.agent.config import tracing_environment

    # As serve.py starts the service with AGENT_TRACING=true.
    for name, value in tracing_environment({"AGENT_TRACING": "true"}).items():
        monkeypatch.setenv(name, value)
    seen = []

    class Watching(cite.ScriptedModel):
        def _generate(self, *args, **kwargs):
            seen.append(tracing_is_enabled())
            return super()._generate(*args, **kwargs)

    service = LocalCite(
        lambda: cite.context(Watching(messages=iter(cite.scripted("Done.").messages)))
    )
    run = service.start(cite.section())
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline
        run.touch()
        time.sleep(0.05)
    assert run.error() is None
    assert seen == [False]
