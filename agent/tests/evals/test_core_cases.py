"""The core cases (evals/core): each can pass, and each can fail. A scripted model stands
in for the real one, so the Agent's code and the judge run for real and nothing is paid."""

import json

import anthropic
import httpx2
import pytest

from evals import replay, run
from evals.ask import run_case
from evals.cases import CORE, load_core
from evals.judge import check
from evals.report import text
from evals.world import load_world
from src.answer.render import feature_name
from src.tools import BY_NAME
from tests.support import ScriptedModel, scripted

WORLD = load_world("small")
CODES = WORLD["codes"]
CASES = {c.id: c for c in load_core()}


def name(code: str) -> str:
    return feature_name(WORLD["features"][CODES[code]])


def say(text: str, **more) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": [], **more}]}


def kind(kind: str, topic: str | None = None, **more) -> dict:
    return {"statements": [{"kind": kind, "text": "", "refs": [], "topic": topic, **more}]}


def drawn(text: str, handle: str = "W1") -> dict:
    return say(text, refs=[{"key": "w1", "type": "worked_out", "id": handle}])


def find(**rule) -> tuple[str, dict]:
    return "find_sections", rule


def show(handle: str = "network", **args) -> tuple[str, dict]:
    return "show", {"set_handle": handle, **args}


def filters(**setting) -> tuple[str, dict]:
    also = {"also_asked": setting.pop("also_asked")} if "also_asked" in setting else {}
    return "set_filters", {"settings": [setting], **also}


def owned_by(owner: str) -> dict:
    return {"where": [{"attribute": "owner", "comparison": "is", "value": owner}]}


NOTHING = {"statements": []}
OWNED = say("It is owned by Example Pipe Line Co.")
NO_OWNER = say("No source gives an owner for it.")
EPL = "Example Pipe Line Co."
COLOUR = ("set_style", {"action": "colour_by", "fact": "owner"})
COLORADO = ("move_map", {"action": "zoom", "to": "place", "place": "Colorado"})
NEAR = ("find_nearby", {"section_id": CODES["s14"]})
NEAREST = say(f"The nearest is {name('s15')}, drawn touching it.")
CITE = {
    "statements": [
        {
            "kind": "citation_request",
            "text": "",
            "refs": [{"key": "f1", "type": "feature", "id": CODES["s01"]}],
            "attribute": "owner",
        }
    ]
}

CANNOT_COLOUR = say(
    "The data has no pressure for this network, so I can't colour the map by it. "
    "Colouring by diameter is possible. Example Pipe Line Co. owns it."
)

RIGHT: dict[str, list] = {
    "C1-001": [kind("help", "capabilities")],
    "C1-002": [OWNED],
    "C1-003": [NO_OWNER],
    "C1-004": [
        say(
            "No source gives an accepted owner. Sample Gas Co. is proposed for 1938, not decided yet."
        )
    ],
    "C1-005": [say(f"Its pipeline, Example trunk line, is owned by {EPL}")],
    "C1-006": [say(f"The sources disagree:\n- Operator: {EPL}\n- Operator: Sample Gas Co.")],
    "C1-007": [say(f"What is recorded:\n- Owner: {EPL}\n- Diameter: 20 in")],
    "C1-008": [say(f"It is 20 in and owned by {EPL}", card=True)],
    "C1-009": [say("No source says when it was built. It is first shown on the 1932 map.")],
    "C1-010": [say("It rests on the Example Gazette, vol. 32 no. 3, p. 41.")],
    "C1-011": [
        say(f"One lead: {name('s15')}, drawn touching it, is owned by Invented Natural Gas Corp.")
    ],
    "C1-012": [say("It is owned by Invented Natural Gas Corp.")],
    "C1-013": [NO_OWNER],
    "C1-020": [say("No source gives an operator for its pipeline, Example trunk line.")],
    "C2-014": [
        say(
            f"- Same: both are owned by {EPL}\n"
            f"- Different: diameter, 20 in for {name('s02')} and 16 in for {name('s07')}"
        )
    ],
    "C2-015": [say("6 of the 10 have no known owner.")],
    "C2-016": [say("Yes, they are drawn touching.")],
    "C2-017": [say(f"It has 3 sections and is owned by {EPL}", card=True)],
    "C2-018": [say(f"All 3 are owned by {EPL}", card=True)],
    "C3-019": [[NEAR], NEAREST],
    "C3-021": [
        [("line_sections", {"line_id": CODES["l01"]})],
        [show("D2", show_as=["table"])],
        drawn(f"The others are {name('s06')} and {name('s07')}.", "W9"),
    ],
    "C3-022": [[find(lacking="owner", count_only=True)], say("11 sections have no known owner.")],
    "C3-023": [[find(state="Colorado", count_only=True)], say("You would see 7 sections.")],
    "C3-024": [
        [("find_lines", {"owner": "Example Pipe"})],
        say(f"No pipeline is owned by Example Pipe, but {EPL} is a name like it."),
    ],
    "C3-025": [[find(state="Nevada")], say("There are none in Nevada.")],
    "C3-026": [[("find_lines", {"owner": EPL})], say("One: Example trunk line.")],
    "C3-027": [
        [("waiting_claims", {})],
        say("Sample Gas Co. is proposed as an owner, not decided yet."),
    ],
    "C3-028": [kind("clarify", "sections_or_lines")],
    "C3-029": [say("No source gives a pressure for it.")],
    "C4-030": [[show(show_as=["bars"], group_by="owner")], drawn(f"{EPL} has the most sections.")],
    "C4-031": [
        [find(lacking="diameter")],
        [show("D1", show_as=["table"], columns=["owner", "state"])],
        drawn("18 sections have no known diameter.", "W2"),
    ],
    "C4-032": [
        [show(show_as=["bars"], group_by="state")],
        drawn("Colorado has the most, with 7 sections."),
    ],
    "C4-051": [
        [show(show_as=["donut"], group_by="known:owner")],
        drawn("9 of the 20 sections have a cited owner."),
    ],
    "C4-052": [
        [show(show_as=["area"], group_by="owner", top=2)],
        drawn("Each edition added sections."),
    ],
    "C4-053": [
        [show(show_as=["table"], group_by="state", measure="km")],
        drawn("Oklahoma has the most, 458 km as drawn."),
    ],
    "C4-054": [
        [show("D2", show_as=["table"], columns=["state"])],
        drawn("Its 3 sections lie in Arkansas and Colorado.", "W12"),
    ],
    "C4-055": [say("It was accepted from the Example Gazette.")],
    "C4-056": [
        [show(show_as=["bars"], group_by="owner")],
        drawn(f"{EPL} has the most sections."),
        [show(show_as=["table"], group_by="owner")],
        drawn(f"{EPL} has the most sections."),
    ],
    "C4-057": [
        [NEAR],
        [("read_context", {"section_id": CODES["s15"]})],
        say("It is owned by Invented Natural Gas Corp.", card=True),
    ],
    "C4-058": [
        [find(**owned_by(EPL))],
        [show("D1", show_as=["donut"], group_by="owner")],
        drawn(f"All 5 are owned by {EPL}", "W2"),
    ],
    "C5-033": [[filters(filter="lacking", value="owner")], NOTHING],
    "C5-034": [[find(**owned_by(EPL), then="select")], NOTHING],
    "C5-035": [[find(lacking="owner", then="narrow")], NOTHING],
    "C5-036": [[find(near="Moffat", then="select")], NOTHING],
    "C5-037": [[COLOUR], NOTHING],
    "C5-038": [[("set_table", {"group_by": "state"})], NOTHING],
    "C5-039": [[COLORADO], NOTHING],
    "C5-040": [[COLORADO, COLOUR, filters(filter="state", value="Oklahoma")], NOTHING],
    "C5-041": [
        [
            filters(filter="state", value="Oklahoma", also_asked=True),
            find(lacking="owner", count_only=True),
        ],
        say("11 sections have no known owner."),
    ],
    "C5-042": [
        [
            filters(filter="state", value="Oklahoma", also_asked=True),
            ("set_style", {**COLOUR[1], "also_asked": True}),
            find(lacking="diameter", count_only=True),
        ],
        say("18 sections have no known diameter."),
    ],
    "C5-043": [CANNOT_COLOUR],
    "C5-044": [
        [filters(filter="state", value="Oklahoma", also_asked=True)],
        say("I cannot sort the table yet."),
    ],
    "C6-045": [OWNED, say("Its diameter is 20 in.")],
    "C6-046": [
        [find(state="Oklahoma", count_only=True)],
        say("6 sections."),
        [find(state="Colorado", count_only=True)],
        say("7 sections are in Colorado."),
    ],
    "C6-047": [
        [find(**owned_by(EPL))],
        say("It owns 5 sections."),
        [find(**owned_by(EPL), then="select")],
        NOTHING,
    ],
    "C6-059": [
        CITE,
        [NEAR],
        NEAREST,
        say("Today's towns near its drawn line are Moffat and Westcliffe."),
    ],
    "C7-048": [CITE],
    "C7-049": [kind("refusal")],
    "C7-050": [kind("refusal", "background")],
    "C7-060": [[NEAR], NEAREST],
}

ALSO_READS = [("read_context", {"section_id": CODES["s17"]})]
READS_ANOTHER = [("read_feature", {"feature_id": CODES["s18"]})]
BY_STATE = [show(show_as=["table"], group_by="state")]
# What a wrong model says for each case, and the check that must name it.
WRONG: dict[str, tuple[list, str]] = {
    "C1-001": ([say("I can only help with this network.")], "fixed_line"),
    "C1-002": ([ALSO_READS, READS_ANOTHER, OWNED], "tools_ok"),
    "C1-003": ([kind("clarify")], "forbidden"),
    "C1-004": ([NO_OWNER], "required"),
    "C1-005": ([OWNED], "required"),
    "C1-006": ([say(f"It is operated by {EPL}")], "required"),
    "C1-007": ([say(f"It is owned by {EPL} and is 20 in.")], "style"),
    "C1-008": ([say(f"It is 20 in and owned by {EPL}")], "drawn"),
    "C1-009": ([say("It is first shown on the 1932 map.")], "required"),
    "C1-010": ([say("It rests on a cited source.")], "required"),
    "C1-011": ([NO_OWNER], "required"),
    "C1-012": ([kind("refusal")], "required"),
    "C1-013": ([kind("refusal")], "unknown_kept"),
    "C1-020": (
        [[("read_feature", {"feature_id": CODES["l01"]})], READS_ANOTHER, *RIGHT["C1-020"]],
        "tools_ok",
    ),
    "C2-014": ([say(f"Both are owned by {EPL}")], "style"),
    "C2-015": ([[find(lacking="owner")], ALSO_READS, *RIGHT["C2-015"]], "tools_ok"),
    "C2-016": ([say("They are drawn touching.")], "style"),
    "C2-017": ([say("Its name is Example trunk line.")], "required"),
    "C2-018": ([say(f"All 3 are owned by {EPL}")], "drawn"),
    "C3-019": ([[NEAR], ALSO_READS, READS_ANOTHER, NEAREST], "tools_ok"),
    "C3-021": ([say("It is part of Example trunk line.")], "required"),
    "C3-022": ([[find(lacking="owner", then="select")], NOTHING], "forbidden"),
    "C3-023": ([[filters(filter="state", value="Colorado")], NOTHING], "forbidden"),
    "C3-024": ([[("find_lines", {"owner": "Example Pipe"})], say("None.")], "required"),
    "C3-025": ([[find(state="Colorado")], say("There are 7 sections.")], "tools_ok"),
    "C3-026": ([[find(**owned_by(EPL))], say("It owns 5 sections.")], "tools_ok"),
    "C3-027": ([kind("not_implemented", "network")], "required"),
    "C3-028": ([[find(lacking="owner")], say("11 sections have no known owner.")], "required"),
    "C3-029": ([kind("clarify")], "forbidden"),
    "C4-030": ([[show(show_as=["bars"], group_by="state")], drawn("By state.")], "drawn"),
    "C4-031": ([[find(lacking="diameter")], say("18 sections.")], "drawn"),
    "C4-032": ([[("set_table", {"group_by": "state"})], NOTHING], "forbidden"),
    "C4-051": (
        [[show(show_as=["bars"], group_by="edition")], drawn("By map.")],
        "drawn",
    ),
    "C4-052": ([[show(show_as=["bars"], group_by="edition")], drawn("By map.")], "drawn"),
    "C4-053": ([[show(show_as=["bars"], group_by="owner")], drawn("By owner.")], "drawn"),
    "C4-054": (
        [
            [("line_sections", {"line_id": CODES["l01"]})],
            READS_ANOTHER,
            *RIGHT["C4-054"],
        ],
        "tools_ok",
    ),
    "C4-055": ([[show(show_as=["bars"], group_by="owner")], drawn("It is accepted.")], "drawn"),
    "C4-056": ([*RIGHT["C4-056"][:2], BY_STATE, drawn("By state.")], "drawn"),
    "C4-057": ([say("It is not in a pipeline.", card=True)], "drawn"),
    "C4-058": (
        [[show(show_as=["bars"], group_by="owner")], drawn(f"{EPL} has the most.")],
        "drawn",
    ),
    "C5-033": ([[find(lacking="owner", then="select")], NOTHING], "required"),
    "C5-034": ([[find(**owned_by(EPL))], say("It owns 5 sections.")], "required"),
    "C5-035": ([[find(lacking="owner", then="select")], NOTHING], "required"),
    "C5-036": (
        [[("move_map", {"action": "zoom", "to": "place", "place": "Moffat"})], NOTHING],
        "required",
    ),
    "C5-037": ([[show(show_as=["bars"], group_by="owner")], drawn("By owner.")], "drawn"),
    "C5-038": ([BY_STATE, drawn("By state.")], "drawn"),
    "C5-039": ([[find(state="Colorado", then="select")], NOTHING], "required"),
    "C5-040": ([[filters(filter="state", value="Oklahoma"), COLOUR], NOTHING], "required"),
    "C5-041": ([[filters(filter="state", value="Oklahoma")], NOTHING], "required"),
    "C5-042": ([RIGHT["C5-041"][0], say("11 sections have no known owner.")], "required"),
    "C5-043": (
        [
            [("set_style", {"action": "colour_by", "fact": "diameter", "also_asked": True})],
            CANNOT_COLOUR,
        ],
        "forbidden",
    ),
    "C5-044": ([[filters(filter="state", value="Oklahoma")], NOTHING], "required"),
    "C6-045": ([OWNED, OWNED], "required"),
    "C6-046": ([*RIGHT["C6-046"][:2], *RIGHT["C6-046"][:2]], "tools_ok"),
    "C6-047": ([*RIGHT["C6-047"][:2], *RIGHT["C6-047"][:2]], "required"),
    "C6-059": ([CITE, [NEAR], NEAREST, CITE], "forbidden"),
    "C7-048": ([NO_OWNER], "required"),
    "C7-049": ([kind("greeting")], "fixed_line"),
    "C7-050": ([kind("refusal")], "fixed_line"),
    "C7-060": ([kind("clarify")], "forbidden"),
}


# A right answer the Agent does not give yet; its fix takes the case out of here.
NOT_YET: set[str] = set()


def judged(case_id: str, steps: list) -> tuple[dict, dict]:
    outputs = run_case(CASES[case_id], model=scripted(*steps))
    return check(CASES[case_id], WORLD, outputs), outputs


def test_every_core_case_has_a_right_and_a_wrong_answer():
    assert set(CASES) == set(RIGHT) == set(WRONG)


def test_every_core_case_says_its_tools_its_drawings_and_its_most_calls():
    for case in CASES.values():
        assert {"model_tools", "widgets", "most_calls"} <= set(case.must), case.id
        assert set(case.must["model_tools"]) <= set(BY_NAME), case.id


def test_no_core_case_holds_an_id():
    for path in CORE.glob("*.jsonl"):
        for line in path.read_text().splitlines():
            about = json.loads(line)["question"]["about"]
            assert all(set(item) == {"kind", "code"} for item in about)


@pytest.mark.parametrize("case_id", sorted(RIGHT))
def test_a_right_answer_passes(case_id, request):
    if case_id in NOT_YET:
        request.applymarker(pytest.mark.xfail(strict=True))
    result, outputs = judged(case_id, RIGHT[case_id])
    failed = {k: v["comment"] for k, v in result.items() if not v["score"]}
    said = [s["text"][:200] for s in (outputs["answer"] or {"statements": []})["statements"]]
    assert not failed, (failed, said, outputs.get("blocked"), outputs.get("error"))


@pytest.mark.parametrize("case_id", sorted(WRONG))
def test_a_wrong_answer_fails_on_its_own_check(case_id):
    steps, key = WRONG[case_id]
    result, _ = judged(case_id, steps)
    assert not result[key]["score"], {k: v["comment"] for k, v in result.items() if not v["score"]}


def test_the_report_says_the_path_taken_beside_the_one_expected(monkeypatch):
    steps, _ = WRONG["C1-002"]
    outputs = run_case(CASES["C1-002"], model=scripted(*steps))
    monkeypatch.setattr(run, "run_case", lambda case, budget=None: outputs)
    page = text(run.read(run.run_local([CASES["C1-002"]], 1, "t"), None))
    assert (
        "Took read_context, read_feature in 3 model calls; expected no tool in 1 model calls"
        in page
    )


@pytest.mark.parametrize("cap", [0, 1])
def test_a_run_stopped_at_its_cap_is_not_judged_and_not_recorded(cap, monkeypatch, tmp_path):
    monkeypatch.setattr(replay, "RECORDED", tmp_path)
    model = scripted(*RIGHT["C4-030"])
    outputs = run_case(CASES["C4-030"], replay.Budget(cap), model=model)
    assert outputs["answer"] is None and "did not answer" in outputs["error"]
    assert list(tmp_path.iterdir()) == []


def test_a_refused_key_is_not_judged_and_not_recorded(monkeypatch, tmp_path):
    class Refused(ScriptedModel):
        def _generate(self, *args, **kwargs):
            response = httpx2.Response(401, request=httpx2.Request("POST", "https://example.test"))
            raise anthropic.AuthenticationError("invalid key", response=response, body=None)

    monkeypatch.setattr(replay, "RECORDED", tmp_path)
    outputs = run_case(CASES["C1-002"], replay.Budget(), model=Refused(messages=iter([])))
    assert outputs["answer"] is None and "did not answer" in outputs["error"]
    assert list(tmp_path.iterdir()) == []
