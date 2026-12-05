import asyncio
import json
import threading
import time

import jsonschema
from langchain_core.runnables import RunnableLambda

from src.agent.config import ROOT
from src.cite.graph import MODEL_CALLS, graph
from src.cite.schemas import JudgeVerdict
from src.cite.stop import stoppable
from tests.cite.support import (
    DEC_14,
    DEC_14_QUOTE,
    ScriptedModel,
    context,
    judge_says,
    scripted,
    section,
    web_search,
)

CONTRACT = ROOT / "contract"

GOOD = {
    "url": DEC_14,
    "quote": DEC_14_QUOTE,
    "claims": [
        {"attribute": "Size", "value": "10-in."},
        {"attribute": "Ownership", "value": "Illinois Pipe Line Co."},
        {"attribute": "YearConstructed", "value": "1939"},
    ],
}
READ = ("read_page", {"url": DEC_14, "find": ["Sandoval", "Patoka"]})
FABRICATED = {
    "url": DEC_14,
    "quote": "The Illinois Pipe Line Co. completed a 12-in. line from Sandoval to Patoka in 1937.",
    "claims": [{"attribute": "YearConstructed", "value": "1937"}],
}


def run(model, judge=None, raw_section=None):
    out = graph.invoke(
        {"section": raw_section or section()}, context=context(model, judge)
    )
    return out["result"], out


def test_one_verified_citation_backs_three_claims_and_a_fabrication_is_kept_as_an_attempt():
    model = scripted(
        [READ],
        [("propose_claim", GOOD)],
        [("propose_claim", FABRICATED)],
        "Done.",
    )
    result, _ = run(model)
    [citation] = result["citations"]
    assert citation["document"] == DEC_14
    assert citation["url"].startswith(DEC_14 + "?q=")
    assert "Sandoval to Patoka" in citation["passage"]
    claims = {c["attribute"]: c for c in result["claims"]}
    assert set(claims) == {"Size", "Ownership", "YearConstructed"}
    assert all(c["citation_ids"] == [citation["id"]] for c in claims.values())
    assert claims["YearConstructed"]["date_sense"] == "laying"
    assert all(c["kind"] == "finding" for c in claims.values())
    [attempt] = result["attempts"]
    assert attempt["stage"] == "verifier" and "not on" in attempt["reason"]
    assert [r["url"] for r in result["pages_read"]] == [DEC_14]
    assert [u["attribute"] for u in result["unknowns"]] == ["LineType"]
    assert "No verified passage" in result["unknowns"][0]["note"]
    assert result["status"] == "ok"


def test_judge_rejection_reaches_the_agent_and_is_kept_as_an_attempt():
    wrong_line = {**GOOD, "claims": [{"attribute": "Size", "value": "12-in."}]}
    model = scripted([("propose_claim", wrong_line)], "Done.")
    judge = judge_says({("Size", "12-in."): "does_not_support"})
    result, out = run(model, judge)
    assert result["claims"] == [] and result["citations"] == []
    [attempt] = result["attempts"]
    assert attempt["stage"] == "judge"
    reply = [m for m in out["messages"] if m.type == "tool"][-1].content
    assert reply.startswith("Rejected Size=12-in. by the reviewer")


def test_an_unclear_verdict_makes_the_claim_a_lead_whatever_it_scores():
    model = scripted([("propose_claim", GOOD)], "Done.")
    result, _ = run(model, judge_says({("Size", "10-in."): "unclear"}))
    size = next(c for c in result["claims"] if c["attribute"] == "Size")
    assert size["confidence"] >= result["cutoff"]
    assert size["kind"] == "lead" and size["flags"] == ["judge_unclear"]
    owner = next(c for c in result["claims"] if c["attribute"] == "Ownership")
    assert owner["kind"] == "finding"


def test_repeating_a_rejected_proposal_is_answered_already_rejected():
    model = scripted(
        [("propose_claim", FABRICATED)], [("propose_claim", FABRICATED)], "Done."
    )
    result, out = run(model)
    assert len(result["attempts"]) == 1
    reply = [m for m in out["messages"] if m.type == "tool"][-1].content
    assert reply.startswith("Already rejected")


def test_call_limit_ends_the_run_with_unknowns():
    read = [READ]
    model = scripted(*[read] * (MODEL_CALLS + 5))
    result, out = run(model)
    assert sum(m.type == "ai" for m in out["messages"]) <= MODEL_CALLS + 1
    assert result["status"] == "ok"
    assert [u["attribute"] for u in result["unknowns"]] == [
        "YearConstructed",
        "Ownership",
        "Size",
        "LineType",
    ]


def test_invalid_section_ends_before_any_model_call():
    model = scripted()  # would raise if called
    result, _ = run(
        model,
        raw_section={
            "pipe_id": "P",
            "section_id": "S",
            "observations": [{"year": 1941}],
        },
    )
    assert result["status"] == "invalid"
    assert "place names, a line name or states" in result["reason"]


def test_judge_outage_rejects_the_claims_and_a_retry_reaches_the_judge():
    calls = []

    def flaky(messages):
        calls.append(1)
        if len(calls) <= 3:
            raise TimeoutError("judge down")
        return JudgeVerdict(verdict="supports", reason="fake judge: supports")

    model = scripted([("propose_claim", GOOD)], [("propose_claim", GOOD)], "Done.")
    result, _ = run(model, RunnableLambda(flaky))
    outages = [a for a in result["attempts"] if a["stage"] == "judge"]
    assert len(outages) == 3
    assert all("reviewer unavailable" in a["reason"] for a in outages)
    assert {c["attribute"] for c in result["claims"]} == {
        "Size",
        "Ownership",
        "YearConstructed",
    }


class BrokenModel(ScriptedModel):
    def _generate(self, *args, **kwargs):
        raise ConnectionError("provider down")


def test_model_failure_ends_the_section_failed_with_a_reason():
    result, _ = run(BrokenModel(messages=iter([])))
    assert result["status"] == "failed"
    assert "ConnectionError" in result["reason"]


def test_a_ruled_out_value_is_an_attempt_and_unasked_attributes_are_refused():
    model = scripted(
        [("propose_claim", {**GOOD, "claims": GOOD["claims"][:2]})],
        [("propose_claim", {**GOOD, "claims": [GOOD["claims"][2]]})],
        "Done.",
    )
    raw = section(
        attributes=["Size", "Ownership"],
        ruled_out=[{"attribute": "Size", "value": "10-in."}],
    )
    result, out = run(model, raw_section=raw)
    assert [c["attribute"] for c in result["claims"]] == ["Ownership"]
    [attempt] = result["attempts"]
    assert (attempt["stage"], attempt["claim"]["value"]) == ("ruled_out", "10-in.")
    replies = [m.content for m in out["messages"] if m.type == "tool"]
    assert replies[-1].startswith("Not asked for in this run: YearConstructed")
    assert [u["attribute"] for u in result["unknowns"]] == ["Size"]


def test_a_section_without_places_flags_every_claim_with_a_reason():
    model = scripted([("propose_claim", GOOD)], "Done.")
    result, _ = run(model, raw_section=section(places=[]))
    assert result["claims"]
    for claim in result["claims"]:
        town = next(c for c in claim["checks"] if c["name"] == "town_near")
        assert town["passed"]  # the state stands in when no place was given
        assert (
            "name and states only" in claim["flag_reasons"]["low_confidence_no_places"]
        )


def test_unknown_note_says_what_was_searched_and_read():
    model = scripted(
        web_search("Sandoval Patoka pipe line", DEC_14, then=[READ]), "Done."
    )
    raw = section(search_window={"from": 1939, "to": 1940})
    result, _ = run(model, raw_section=raw)
    note = next(u["note"] for u in result["unknowns"] if u["attribute"] == "Size")
    assert "1 web searches of the listed sources" in note
    assert "1 pages read (Internet Archive)" in note


def test_cancelling_the_stream_stops_the_run_before_its_next_model_call():
    started, calls = threading.Event(), []

    class Slow(ScriptedModel):
        def _generate(self, *args, **kwargs):
            calls.append(1)
            started.set()
            time.sleep(0.2)
            return super()._generate(*args, **kwargs)

    read = [READ]
    model = Slow(messages=iter([*scripted(*[read] * 20).messages]))

    async def main():
        async def consume():
            # As the Agent Server reads a run: each step in a task of its own.
            stream = stoppable(
                graph.astream, {"section": section()}, context=context(model)
            )
            end = object()
            while await asyncio.create_task(anext(stream, end)) is not end:
                pass

        task = asyncio.create_task(consume())
        await asyncio.to_thread(started.wait, 30)
        task.cancel()
        at_cancel = len(calls)
        await asyncio.sleep(1.5)
        return at_cancel

    at_cancel = asyncio.run(main())
    assert len(calls) == at_cancel


def test_a_result_fits_what_the_studio_agent_reads():
    """The Agent's contract for a search's result (contract/cite-result.schema.json)."""
    schema = json.loads((CONTRACT / "cite-result.schema.json").read_text())
    model = scripted([("propose_claim", GOOD)], "Done.")
    raw = section(places_given=["Sandoval"], attributes=["Size", "Ownership"])
    result, _ = run(model, raw_section=raw)
    jsonschema.validate(result, schema)
    invalid, _ = run(
        scripted(), raw_section={"pipe_id": "P", "section_id": "S", "observations": []}
    )
    jsonschema.validate(invalid, schema)


def test_the_stop_token_in_a_runs_config_can_be_checkpointed():
    """The server pickles a run's config with each checkpoint (seen live: an event in
    it failed every run that had a thread)."""
    import pickle

    seen = []

    async def astream(input, config, **kwargs):
        seen.append(config)
        yield "step"

    async def main():
        return [c async for c in stoppable(astream, {}, {"configurable": {"a": 1}})]

    assert asyncio.run(main()) == ["step"]
    pickle.dumps(seen[0])
    assert seen[0]["configurable"]["a"] == 1
