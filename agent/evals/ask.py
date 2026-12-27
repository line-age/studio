"""Asking a case: the Agent on its invented world, answered live, from a recording or by a
given model, and the record kept of what it did."""

import datetime as dt
import hashlib
import json
import os
import subprocess
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig

from evals import replay
from evals.cases import DOWN, Case, question_for
from evals.world import FakeCite, FakeStore, load_world
from src.answer.render import fixed_lines

HERE = Path(__file__).parent


def _message(question: dict[str, Any], n: int) -> HumanMessage:
    return HumanMessage(
        content=question["words"], id=f"q{n}", additional_kwargs={"question": question}
    )


def _key(case: Case) -> str:
    parts = [case.id, case.world, case.question, case.turns, case.cite]
    # Only when set, so every recording made before the field existed keeps its key.
    return replay.key_of(json.dumps([*parts, case.down] if case.down else parts))


def _pressed(question: dict[str, Any], state: dict[str, Any] | None) -> dict[str, Any]:
    """The question with its button pointed at the answer before it. A card's id is made
    when the Agent answers, so a case names it `last:change` (or `view`, `search`, `way`):
    the newest such thing in the last answer, as Studio sends the id of what was pressed.
    A next step is found by its label, which the question's words must be."""
    offer = (question.get("action") or {}).get("offer") or ""
    if not offer.startswith("last:"):
        return question
    what = offer.removeprefix("last:")
    statements = ((state or {}).get("answer") or {}).get("statements") or []
    things = [
        thing
        for statement in statements
        for thing in (statement.get(what) if what == "way" else [statement.get(what)]) or []
        if thing
    ]
    if what == "way":
        # An answer may hold several buttons: the one pressed is the one whose words these are.
        things = [thing for thing in things if thing.get("label") == question["words"]]
    found = [thing["id"] for thing in things]
    if not found:
        raise LookupError(f"the answer before holds no {what} to press")
    return {**question, "action": {**question["action"], "offer": found[-1]}}


class _Searches:
    """Counts the searches each turn started: by a press of Search, or by anything else."""

    def __init__(self, cite: FakeCite | None) -> None:
        self.cite, self.seen, self.pressed, self.unasked = cite, 0, 0, 0

    def turn(self, question: dict[str, Any]) -> None:
        started = len(self.cite.inputs) - self.seen if self.cite else 0
        self.seen += started
        if (question.get("action") or {}).get("kind") == "search":
            self.pressed += started
        else:
            self.unasked += started


# The Agent's lines for a model that never answered: its key, its account or its service.
_UNREACHED = ("model_no_access", "model_timed_out", "model_busy")


def _model_unanswered(state: dict[str, Any]) -> str | None:
    """Why the model did not answer, when that is not the Agent's doing: nothing to judge
    and nothing to record."""
    lines = {fixed_lines("gas")[name] for name in _UNREACHED}
    statements = (state.get("answer") or {}).get("statements") or []
    blocked = json.dumps(state.get("blocked") or [])
    if any(s["text"] in lines for s in statements) or replay.OverBudget.__name__ in blocked:
        return f"the model did not answer: {blocked}"[:500]
    return None


def _ready_offer(state: dict[str, Any]) -> dict[str, Any] | None:
    for st in (state.get("answer") or {}).get("statements") or []:
        if st["kind"] == "search_offer" and st["search"]["ready"]:
            return st
    return None


def _press_search(graph, state, case: Case, number: int, config, searches: "_Searches"):
    """Search pressed, as Studio does: the search runs in its own turn, and the case is
    judged on what the person reads, the offer's place taken by it."""
    offer = _ready_offer(state)
    if offer is None or not (case.press_search and case.searches):
        return state, False
    press = {
        "words": "Search",
        "about": [],
        "network": "gas",
        "action": {"kind": "search", "offer": offer["search"]["id"]},
    }
    after = graph.invoke({"messages": [_message(press, number)]}, config)
    before = state["answer"]["statements"]
    i = before.index(offer)
    merged = [*before[:i], *after["answer"]["statements"], *before[i + 1 :]]
    searches.turn(press)
    return {**after, "answer": {**after["answer"], "statements": merged}}, True


def run_case(
    case: Case,
    budget: "replay.Budget | None" = None,
    *,
    model: "BaseChatModel | None" = None,
    callbacks: "Sequence[BaseCallbackHandler]" = (),
) -> dict[str, Any]:
    """Ask one case's question of the Agent on its world. Returns what the checks read.

    With a `budget` the model is called and what it said is recorded; without one the
    case is answered from its recording, and a case with none, or a stale one, is said
    to be stale and not run. A `model` given here answers in the recording's place, and
    `callbacks` watch every graph run.

    A case that searches runs its turns on one thread, with the fake cite and a proposal
    client into the fake store; it is timed from its last question."""
    from langgraph.checkpoint.memory import InMemorySaver

    from src.agent.graph import build_graph

    world = load_world(case.world)
    store = FakeStore(world, fail=DOWN[case.down].get("store") if case.down else None)
    cite = (
        FakeCite(*case.cite, polls=1, unreachable=case.down == "search") if case.searches else None
    )
    key = _key(case)
    recorder = replay.Recorder(budget) if budget is not None else None
    asked, searches = replay.Asked(), _Searches(cite)
    if budget is None and model is None:
        model = replay.load(case.id, key)
    if budget is None and model is None:
        return {
            "answer": None,
            "tools": [],
            "stale": True,
            "error": "no recording for it as it is now",
        }
    try:
        if case.searches:
            graph = build_graph(
                store=store.client(), model=model, cite=cite, writer=store.writer(), cite_poll=0.05
            )
            graph.checkpointer = InMemorySaver()
        elif case.acts:
            graph = build_graph(store=store.client(), model=model, cite=None, writer=store.writer())
            graph.checkpointer = InMemorySaver()
        else:
            graph = build_graph(store=store.client(), model=model, cite=None, writer=None)
        config: RunnableConfig = {"configurable": {"thread_id": "case"}}
        config["callbacks"] = [*([recorder] if recorder is not None else []), asked, *callbacks]
        state = None
        n = 0
        for turn in case.turns:
            n += 1
            question = _pressed(question_for(case, world, turn), state)
            state = graph.invoke({"messages": [_message(question, n)]}, config)
            searches.turn(question)
            if case.cite:
                state, earlier = _press_search(graph, state, case, n + 1, config, searches)
                n += earlier
        asked.question()
        start = time.perf_counter()
        question = _pressed(question_for(case, world), state)
        state = graph.invoke({"messages": [_message(question, n + 1)]}, config)
        searches.turn(question)
        state, pressed = _press_search(graph, state, case, n + 2, config, searches)
    except Exception as exc:  # noqa: BLE001 - a crash is a failed case, not a failed run
        return {"answer": None, "tools": [], "error": f"{type(exc).__name__}: {exc}"[:500]}
    if recorder is not None:
        if unanswered := _model_unanswered(state):
            return {"answer": None, "tools": [], "error": unanswered}
        replay.save(case.id, key, recorder.calls)
    return {
        "calls": len(recorder.calls) if recorder else 0,
        "tokens_in": sum(c["tokens_in"] for c in recorder.calls) if recorder else 0,
        "tokens_out": sum(c["tokens_out"] for c in recorder.calls) if recorder else 0,
        "tokens_cached": sum(c.get("tokens_cached", 0) for c in recorder.calls) if recorder else 0,
        # What the fake cite was asked and gave, and what store took: for the checks.
        "cite_inputs": cite.inputs if cite else [],
        "cite_results": [r.result() for r in cite.runs.values() if r.result()] if cite else [],
        "writes": len(store.bundles),
        "world_after": store.world if store.bundles else None,
        "words": [t["words"] for t in case.turns],
        # From the question in to the checked answer out, as a person waits for it.
        "seconds": round(time.perf_counter() - start, 2),
        **(_timing(recorder.times, start) if recorder else {}),
        "answer": state.get("answer"),
        "pressed": pressed,
        "tools": state.get("tools") or [],
        "blocked": state.get("blocked") or [],
        "store_reads": len(store.requests),
        # The tools the model asked for itself, apart from the reads code makes first.
        "model_tools": asked.tools,
        "tool_calls": asked.calls,
        "model_calls": asked.model_calls,
        # Searches started by a press of Search, and started by anything else.
        "cite_pressed": searches.pressed,
        "cite_unasked": searches.unasked,
    }


def _meta(name: str, repeat: int, mode: str) -> dict[str, Any]:
    from src.prompts.system import SYSTEM

    commit = subprocess.run(
        ["git", "rev-parse", "--short", "HEAD"],
        capture_output=True,
        text=True,
        cwd=HERE,
        check=False,
    ).stdout.strip()
    return {
        "name": name,
        "at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "model": os.environ.get("AGENT_MODEL", "anthropic:claude-sonnet-5-5"),
        "commit": commit,
        "prompt": hashlib.sha256(SYSTEM.encode()).hexdigest()[:12],
        "repeat": repeat,
        "mode": mode,
    }


def _entry(case: Case) -> dict[str, Any]:
    return {
        "behaviour": case.behaviour,
        "split": case.split,
        "labeled_by": case.labeled_by,
        "kind": case.kind,
        "scenario": case.scenario,
        # A case that asks for a fixed line: that line is its answer, not a fallback.
        "fixed_line": case.must.get("fixed_line"),
        "attached": len(case.question.get("about", [])),
        "cite": case.searches,
        "questions": 1 + len(case.turns),
        "asked": case.question["words"],
        "expects": {k: case.must[k] for k in ("model_tools", "most_calls") if k in case.must},
        "repeats": [],
    }


def _text(outputs: dict[str, Any]) -> str:
    answer = outputs.get("answer") or {"statements": []}
    return "\n".join(s["text"] for s in answer["statements"]) or outputs.get("error", "")


def _timing(times: list[tuple[float, float]], start: float) -> dict[str, Any]:
    """The last question's model calls, timed: when the first one came back (the first
    step Studio shows), and how long each took."""
    calls = sorted((a, b) for a, b in times if a >= start)
    if not calls:
        return {}
    return {
        "first_step": round(calls[0][1] - start, 2),
        "model_seconds": round(sum(b - a for a, b in calls), 2),
        "call_seconds": [round(b - a, 2) for a, b in calls],
    }
