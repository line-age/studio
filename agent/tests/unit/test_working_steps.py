"""The steps Studio's working line follows while the loop runs (plan 003, C4; Figma
"Agent: working states", `127:244`). The graph sends them on its custom stream as they
change: thinking before a tool, each tool by its kind (never its code name), the plan
when more than one runs at once, reading what came back. What is saved with the reply is
what was read, as before. On the invented world, with a scripted model."""

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.agent.reply import Steps
from src.tools import TOOL_KEYS, TOOLS
from tests.support import scripted, studio_message

WORDS = "How many sections are there by owner?"
DRAFT = {"statements": [{"kind": "answer", "text": "The network has 20 sections.", "refs": []}]}


@pytest.fixture
def world():
    return load_world("small")


def run(world, *turns):
    """The question through the graph; every list of steps the stream sent, and the end."""
    graph = build_graph(store=FakeStore(world).client(), model=scripted(*turns, DRAFT))
    sent: list[list[dict]] = []
    end = None
    for mode, chunk in graph.stream(
        {"messages": [studio_message(WORDS, {"words": WORDS}, id="q1")]},
        stream_mode=["custom", "values"],
    ):
        if mode == "custom" and isinstance(chunk, dict) and "steps" in chunk:
            sent.append(chunk["steps"])
        if mode == "values" and isinstance(chunk, dict):
            end = chunk
    return sent, end


def running(steps):
    return [s for s in steps if not s["done"]]


def test_every_tool_has_a_kind_studio_words():
    assert {t.name for t in TOOLS} == set(TOOL_KEYS)


def test_it_thinks_before_a_tool_then_names_the_tool_by_its_kind(world):
    sent, _ = run(
        world, [("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "owner"})]
    )
    assert running(sent[0]) == [{"text": "Reading the data", "done": False, "phase": "thinking"}]
    tools = [s for steps in sent for s in running(steps) if s.get("phase") == "tool"]
    assert tools and all(s["tool"] == "count" for s in tools)
    assert all(s["tool"] != "show" for s in tools), "the tool's own name is never shown"
    # Back from the tool, it reads what came back.
    assert any(s.get("phase") == "reading" for steps in sent for s in running(steps)), (
        "reading the result follows the tool"
    )


def test_one_tool_is_no_plan(world):
    sent, _ = run(
        world, [("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "owner"})]
    )
    assert not any(s.get("plan") for steps in sent for s in steps)


def test_two_tools_at_once_are_a_plan_that_ticks_off(world):
    sent, _ = run(
        world,
        [
            ("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "owner"}),
            ("show", {"set_handle": "network", "show_as": ["donut"], "group_by": "known:owner"}),
        ],
    )
    planned = next(steps for steps in sent if any(s.get("plan") for s in steps))
    plan = [s for s in planned if s.get("plan")]
    assert len(plan) == 2
    assert all(s["waiting"] and not s["done"] for s in plan)
    # By the time it reads the result both steps are ticked off.
    reading = next(
        steps for steps in sent if any(s.get("phase") == "reading" and not s["done"] for s in steps)
    )
    assert all(s["done"] for s in reading if s.get("plan"))


def test_the_saved_reply_keeps_what_was_read_and_no_live_step(world):
    _, end = run(
        world, [("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "owner"})]
    )
    assert end is not None
    assert all(s.get("phase") not in {"tool", "reading"} for s in end["steps"])
    assert all(s["done"] for s in end["steps"])


def test_the_saved_reply_keeps_a_plan_done_and_nothing_else_live(world):
    _, end = run(
        world,
        [
            ("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "owner"}),
            ("show", {"set_handle": "network", "show_as": ["donut"], "group_by": "known:owner"}),
        ],
    )
    assert end is not None
    plan = [s for s in end["steps"] if s.get("plan")]
    assert len(plan) == 2
    assert all(s["done"] and not s.get("waiting") and s["tool"] == "count" for s in plan)
    assert not any(s.get("phase") == "reading" for s in end["steps"])
    assert not any(s.get("phase") == "tool" and not s.get("plan") for s in end["steps"])


def test_a_planned_step_that_never_ran_stays_waiting():
    steps = Steps()
    steps.planned([("a", "store"), ("b", "count")])
    steps.tool_started("a", "store")
    steps.tool_ended("a")
    steps.drop_live()
    steps.finish_all()
    assert [s.get("waiting", False) for s in steps.items] == [False, True]


def test_a_tool_that_fails_is_marked_failed():
    steps = Steps()
    steps.tool_started("c1", "store")
    steps.tool_ended("c1", failed=True)
    assert steps.items == [
        {
            "text": "store",
            "done": True,
            "phase": "tool",
            "tool": "store",
            "id": "c1",
            "failed": True,
        }
    ]


def test_reading_waits_while_a_tool_still_runs():
    steps = Steps()
    steps.planned([("a", "store"), ("b", "count")])
    steps.tool_started("a", "store")
    steps.tool_ended("a")
    steps.reading()
    assert not any(s.get("phase") == "reading" for s in steps.items)


def test_every_change_is_sent_as_it_happens():
    sent: list[dict] = []
    steps = Steps(sent.append)
    steps.start("Writing the answer", phase="thinking")
    steps.tool_started("c1", "count")
    steps.tool_ended("c1")
    assert [len(s["steps"]) for s in sent] == [1, 2, 2]
    assert sent[-1]["steps"][-1]["done"] is True


def test_a_find_that_keeps_an_empty_set_ends_in_nothing_found(world):
    sent, _ = run(
        world,
        [
            (
                "find_sections",
                {"where": [{"attribute": "diameter", "comparison": "is", "value": "999 in"}]},
            )
        ],
    )
    ended = [s for steps in sent for s in steps if s.get("phase") == "tool" and s["done"]]
    assert ended and all(s.get("nothing") for s in ended)


def test_a_find_that_keeps_sections_does_not(world):
    sent, _ = run(world, [("find_sections", {"lacking": "owner"})])
    ended = [s for steps in sent for s in steps if s.get("phase") == "tool" and s["done"]]
    assert ended and not any(s.get("nothing") for s in ended)


def test_a_step_ended_in_nothing_says_so():
    steps = Steps()
    steps.tool_started("a", "store")
    steps.tool_ended("a", nothing=True)
    [step] = [s for s in steps.items if s.get("phase") == "tool"]
    assert step["nothing"] and step["done"] and not step.get("failed")


def test_two_finds_at_once_each_end_on_their_own_sets(world):
    sent, _ = run(
        world,
        [
            (
                "find_sections",
                {"where": [{"attribute": "diameter", "comparison": "is", "value": "999 in"}]},
            ),
            ("find_sections", {"lacking": "owner"}),
        ],
    )
    last = {s.get("text"): s for steps in sent for s in steps if s.get("phase") == "tool"}
    ended = [s for steps in sent[-1:] for s in steps if s.get("phase") == "tool" and s["done"]]
    assert len(ended) == 2, last
    assert sorted(bool(s.get("nothing")) for s in ended) == [False, True]
