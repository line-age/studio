"""A search pressed in the chat runs cite's engine in this process: the real graph on
both sides, the engine's model scripted and its pages the recorded ones. No network,
no key."""

import threading
import time

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from evals.world import load_world
from src.agent.graph import build_graph
from src.cite.local import LocalCite
from src.flows.cite_flow import CITE_LINES
from tests.cite import support as cite
from tests.cite.corpus_support import HITS, MARCH_38, QUOTE, Corpus, answer, corpus_context
from tests.support import scripted as scripted_agent
from tests.support import studio_message
from tests.unit.test_cite import Chat, offered, request

GOOD = {
    "url": MARCH_38,
    "quote": QUOTE,
    "claims": [{"attribute": "Ownership", "value": "Blue Harrow Pipe Line Co."}],
}
READ = ("read_page", {"url": MARCH_38})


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


@pytest.fixture
def engine(tmp_path):
    def _engine(*steps, corpus=None, model=None, **kwargs):
        journals = corpus or Corpus(answer(*HITS, total=463), answer(*HITS, total=15))
        # Web search left on, as the engine's own default: a search here turns it off.
        ctx = corpus_context(model or cite.scripted(*steps), journals, tmp_path)
        return LocalCite(lambda: ctx, **kwargs)

    return _engine


def press(chat, world):
    s01 = world["codes"]["s01"]
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01], press=False)
    offer = offered(out)["search"]["id"]
    return chat.ask("Search", action={"kind": "search", "offer": offer}, press=False)


def test_a_search_runs_the_engine_here_and_shows_its_lines_and_what_it_found(world, engine):
    chat = LiveChat(
        world,
        request(world["codes"]["s01"], places=["Sampleton"]),
        cite=engine([READ], [("propose_claim", GOOD)], "Done."),
    )
    out = press(chat, world)
    steps = [s["text"] for s in out["steps"] if s.get("by") == "cite"]
    assert steps[:2] == [
        "Searching our sources",
        "Our corpus of the journals: searched, 2 pages listed",
    ]
    assert not any("web" in step for step in steps)
    [found] = [s for s in out["answer"]["statements"] if s["kind"] == "finding"]
    f = found["finding"]
    assert (f["value"], f["source"], f["page"], f["url"]) == (
        "Blue Harrow Pipe Line Co.",
        "Our journals",
        "38",
        MARCH_38,
    )
    [step] = [s for s in out["answer"]["statements"] if s["kind"] == "search_step"]
    journals = step["journals"]
    assert (journals["passages"], journals["listed"], journals["opened"]) == (463, 2, 1)
    assert [p["opened"] for p in journals["pages"]] == [True, False]
    assert out["cite"]["runs"][-1]["outcome"] == f"found {f['handle']}"


def test_an_engine_that_cannot_start_ends_the_search_as_failed(world):
    def no_key():
        raise RuntimeError("no API key")

    chat = LiveChat(
        world, request(world["codes"]["s01"], places=["Sampleton"]), cite=LocalCite(no_key)
    )
    out = press(chat, world)
    searched = [s["text"] for s in out["answer"]["statements"] if s["kind"] == "searched"]
    assert searched == ["The search could not finish. Nothing was found and nothing was written."]


def test_a_search_nobody_follows_stops_before_the_engines_next_model_call(engine):
    calls = []

    class Slow(cite.ScriptedModel):
        def _generate(self, *args, **kwargs):
            calls.append(1)
            time.sleep(0.3)
            return super()._generate(*args, **kwargs)

    model = Slow(messages=iter(cite.scripted(*[[READ]] * 9).messages))
    service = engine(model=model, idle_seconds=0.2)
    run = service.start(cite.section())
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline
        time.sleep(0.05)
    assert run.error() == "stopped" and run.result() is None
    assert len(calls) <= 2


def test_the_engine_is_never_traced_even_when_the_agent_is(monkeypatch, engine):
    from langsmith.utils import tracing_is_enabled

    from src.config import tracing_environment

    # As serve.py starts the service with AGENT_TRACING=true.
    for name, value in tracing_environment({"AGENT_TRACING": "true"}).items():
        monkeypatch.setenv(name, value)
    seen = []

    class Watching(cite.ScriptedModel):
        def _generate(self, *args, **kwargs):
            seen.append(tracing_is_enabled())
            return super()._generate(*args, **kwargs)

    service = engine(model=Watching(messages=iter(cite.scripted("Done.").messages)))
    run = service.start(cite.section())
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline
        run.touch()
        time.sleep(0.05)
    assert run.error() is None
    assert seen == [False]


def test_a_search_never_offers_the_model_the_web_whatever_it_is_given(engine):
    offered = []

    class Watching(cite.ScriptedModel):
        def bind_tools(self, tools, **kwargs):
            offered.append([t for t in tools if isinstance(t, dict)])
            return self

    run = engine(model=Watching(messages=iter(cite.scripted("Done.").messages))).start(
        cite.section()
    )
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline
        run.touch()
        time.sleep(0.05)
    assert run.error() is None and offered == [[]]


def test_journals_that_do_not_answer_end_the_search_as_failed_and_say_so(world, engine):
    s01 = world["codes"]["s01"]
    chat = LiveChat(world, request(s01, places=["Sampleton"]), cite=engine(corpus=Corpus(503)))
    said = [s["text"] for s in press(chat, world)["answer"]["statements"][1:]]
    assert said == [CITE_LINES["journals_unreachable"]]


# One search at a time, and several chats ------------------------------------------------


class Held(cite.ScriptedModel):
    """The engine's model, answering only once it is let go."""

    def _generate(self, *args, **kwargs):
        GATE.wait(20)
        return super()._generate(*args, **kwargs)


GATE = threading.Event()


@pytest.fixture
def held_engine(engine):
    GATE.clear()
    said = [[READ], [("propose_claim", GOOD)], "Done."]
    yield engine(model=Held(messages=iter(cite.scripted(*said, *said).messages)))
    GATE.set()


def _finish(run):
    deadline = time.monotonic() + 20
    while not run.done():
        assert time.monotonic() < deadline
        run.touch()
        time.sleep(0.01)


def _states_of_search(chat, world):
    """The states a pressed Search goes through, as Studio is sent them."""
    out = chat.ask(
        "Find who owned it; it runs through Sampleton.", [world["codes"]["s01"]], press=False
    )
    action = {"kind": "search", "offer": offered(out)["search"]["id"]}
    message = studio_message("Search", {"words": "Search", "about": [], "action": action}, id="q9")
    config = {"configurable": {"thread_id": "t"}, "recursion_limit": 500}
    return chat.graph.stream({"messages": [message]}, config, stream_mode="values")


def test_a_search_waits_for_another_chats_and_then_runs(world, held_engine):
    other = held_engine.start(cite.section())
    chat = LiveChat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=held_engine)
    shown, state = [], {}
    for state in _states_of_search(chat, world):
        steps = [s["text"] for s in state.get("steps") or []]
        shown.append(steps)
        other.touch()
        if "Waiting for another search to finish" in steps:
            GATE.set()
    assert ["Starting the search", "Waiting for another search to finish"] in shown
    assert "Searching our sources" in shown[-1]
    assert "finding" in [s["kind"] for s in state["answer"]["statements"]]
    assert other.result() is not None and state["cite_job"] is None


def test_a_search_stopped_while_it_waits_never_starts(world, held_engine):
    other = held_engine.start(cite.section())
    chat = LiveChat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=held_engine)
    for state in _states_of_search(chat, world):
        if any(s["text"].startswith("Waiting") for s in state.get("steps") or []):
            break
    GATE.set()
    _finish(other)
    assert list(held_engine._runs) == [other.id]


def test_what_a_search_found_is_still_there_once_the_next_has_started(held_engine):
    GATE.set()
    first = held_engine.start(cite.section())
    _finish(first)
    second = held_engine.start(cite.section())
    assert held_engine.get(first.id) is first and first.result() is not None
    _finish(second)


def test_only_the_latest_searches_are_kept(engine, monkeypatch):
    monkeypatch.setattr("src.cite.local.KEPT_RUNS", 2)

    def no_key():
        raise RuntimeError("no API key")

    service, runs = LocalCite(no_key), []
    for _ in range(3):
        runs.append(service.start(cite.section()))
        _finish(runs[-1])
    assert [service.get(run.id) for run in runs] == [None, *runs[1:]]
