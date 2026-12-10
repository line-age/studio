"""The whole result of a scripted search, byte for byte.

Each case runs the graph offline with a scripted model and compares the result, as
JSON, with the file kept in `tests/golden/`. Written to freeze the engine's output
across a move of its code: a result that differs means behaviour changed. Rewrite the
files only on purpose: `GOLDEN_WRITE=1 uv run pytest tests/test_golden.py`.
"""

import json
import os
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest

from src.cite.graph import graph
from tests.cite.support import (
    DEC_14,
    DEC_14_QUOTE,
    IA,
    context,
    judge_says,
    scripted,
    section,
    web_search,
)

GOLDEN = Path(__file__).resolve().parent / "golden"

JAN_18 = IA + "sim_oil-gas-journal_1940-01-18_38_36"
JAN_18_QUOTE = (
    "A new station is being erected at Sandoval and 7 miles of 10-in. and 7% miles "
    "of 12-in. are being laid from Sandoval north to the main line."
)
SIZE_10 = {"attribute": "Size", "value": "10-in."}
GOOD = {
    "url": DEC_14,
    "quote": DEC_14_QUOTE,
    "claims": [
        SIZE_10,
        {"attribute": "Ownership", "value": "Illinois Pipe Line Co."},
        {"attribute": "YearConstructed", "value": "1939"},
    ],
}
FABRICATED = {
    "url": DEC_14,
    "quote": "The Illinois Pipe Line Co. completed a 12-in. line from Sandoval to Patoka in 1937.",
    "claims": [{"attribute": "YearConstructed", "value": "1937"}],
}
READ = ("read_page", {"url": DEC_14, "find": ["Sandoval", "Patoka"]})
WIKI = "https://en.wikipedia.org/wiki/Illinois_Pipe_Line"


def propose(url, quote, *claims):
    return ("propose_claim", {"url": url, "quote": quote, "claims": list(claims)})


def _cases() -> Iterator[tuple[str, Callable[[], Any], Callable[[], Any] | None, dict | None]]:
    yield (
        "three_claims_and_a_fabrication",
        lambda: scripted(
            [READ], [("propose_claim", GOOD)], [("propose_claim", FABRICATED)], "Done."
        ),
        None,
        None,
    )
    yield (
        "judge_rejects",
        lambda: scripted(
            [("propose_claim", {**GOOD, "claims": [{"attribute": "Size", "value": "12-in."}]})],
            "Done.",
        ),
        lambda: judge_says({("Size", "12-in."): "does_not_support"}),
        None,
    )
    yield (
        "judge_unclear_is_a_lead",
        lambda: scripted([("propose_claim", GOOD)], "Done."),
        lambda: judge_says({("Size", "10-in."): "unclear"}),
        None,
    )
    yield (
        "invalid_section",
        lambda: scripted(),
        None,
        {"pipe_id": "P", "section_id": "S", "observations": [{"year": 1941}]},
    )
    yield (
        "ruled_out_and_unasked",
        lambda: scripted(
            [("propose_claim", {**GOOD, "claims": GOOD["claims"][:2]})],
            [("propose_claim", {**GOOD, "claims": [GOOD["claims"][2]]})],
            "Done.",
        ),
        None,
        section(
            attributes=["Size", "Ownership"],
            ruled_out=[{"attribute": "Size", "value": "10-in."}],
        ),
    )
    yield (
        "no_places",
        lambda: scripted([("propose_claim", GOOD)], "Done."),
        None,
        section(places=[]),
    )
    yield (
        "web_search_then_read_nothing_proposed",
        lambda: scripted(
            web_search(
                "Sandoval Patoka pipe line 1939",
                DEC_14,
                "https://www.loc.gov/item/sn1/",
                then=[READ],
            ),
            "Done.",
        ),
        None,
        section(search_window={"from": 1939, "to": 1940}),
    )
    yield (
        "off_the_list",
        lambda: scripted(
            [("read_page", {"url": WIKI})], [propose(WIKI, DEC_14_QUOTE, SIZE_10)], "Done."
        ),
        None,
        None,
    )
    yield (
        "listed_page_not_readable",
        lambda: scripted([("read_page", {"url": "https://www.loc.gov/item/sn1/"})], "Done."),
        None,
        None,
    )
    yield (
        "web_search_could_not_run",
        lambda: scripted(web_search("Sandoval Patoka", error="unavailable"), "Done."),
        None,
        None,
    )
    yield (
        "one_failed_search_among_working_ones",
        lambda: scripted(
            web_search("Sandoval Patoka", error="too_many_requests", n=1, then=[READ]),
            web_search("Sandoval Patoka pipe line", DEC_14, n=2, then=[READ]),
            "Done.",
        ),
        None,
        None,
    )
    yield (
        "nothing_ties_it_to_the_section",
        lambda: scripted([propose(DEC_14, DEC_14_QUOTE, SIZE_10)], "Done."),
        None,
        section(
            name=None,
            places=["Odessa", "Midland"],
            states=["TX"],
            search_window={"from": 1930, "to": 1931},
        ),
    )
    yield (
        "second_document_agrees",
        lambda: scripted(
            [propose(DEC_14, DEC_14_QUOTE, SIZE_10)],
            [propose(JAN_18, JAN_18_QUOTE, SIZE_10)],
            "Done.",
        ),
        None,
        None,
    )
    yield (
        "documents_disagree",
        lambda: scripted(
            [propose(DEC_14, DEC_14_QUOTE, SIZE_10)],
            [propose(JAN_18, JAN_18_QUOTE, {"attribute": "Size", "value": "12-in."})],
            "Done.",
        ),
        None,
        None,
    )
    yield (
        "given_places_and_two_attributes",
        lambda: scripted([("propose_claim", GOOD)], "Done."),
        None,
        section(places_given=["Sandoval"], attributes=["Size", "Ownership"]),
    )


CASES = {name: (model, judge, raw) for name, model, judge, raw in _cases()}


def normalised(result: dict) -> str:
    """The result as text. What a clock decides is taken out; nothing else."""
    result = json.loads(json.dumps(result))
    cost = result.get("cost")
    if isinstance(cost, dict):
        for key in [k for k in cost if "second" in k or "elapsed" in k]:
            cost[key] = 0
    return json.dumps(result, indent=1, sort_keys=True, ensure_ascii=False) + "\n"


@pytest.mark.parametrize("name", sorted(CASES))
def test_a_scripted_search_gives_the_result_on_file(name):
    model, judge, raw = CASES[name]
    out = graph.invoke(
        {"section": raw or section()},
        context=context(model(), judge() if judge else None),
    )
    text = normalised(out["result"])
    path = GOLDEN / f"{name}.json"
    if os.environ.get("GOLDEN_WRITE"):
        GOLDEN.mkdir(exist_ok=True)
        path.write_text(text)
    assert text == path.read_text()
