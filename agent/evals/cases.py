"""Use cases: a question, the invented world it runs on, and what the answer must and
must not hold. One `.jsonl` file per behaviour in `cases/`.

A case names things by the short codes of its world (`s01`), never by id, and a claim as
`code.attribute.status` (`s03.owner.candidate`; add `#1` for the second such claim).
"""

import json
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from evals.world import load_world

CASES = Path(__file__).parent / "cases"
# The second namespace (2026-11-30): the first one's ids belong to a dataset since deleted
# in LangSmith, which never gives an example's id out again.
NAMESPACE = uuid.UUID("0c1d7e57-ca5e-4000-8000-000000000001")
SPLITS = ("dev", "held_out")
# What must keep passing while a behaviour is built: its cases run with these.
KEEPS = {
    "B02": ["B01"],
    "B03": ["B01", "B02"],
    "B17": ["B01", "B02"],
    "B18": ["B01", "B02", "B17"],
    "B19": ["B01", "B02", "B17", "B18"],
    "B20": ["B01", "B02", "B17", "B18", "B19"],
    # Searching with cite: each keeps what store says (B01, B02) and the leads (B20).
    **{b: ["B01", "B02", "B20"] for b in ("B21", "B22", "B23", "B24", "B25", "B26", "B27")},
    # Proposing a pipeline: a question about a pipeline still reads store (B18).
    "B28": ["B01", "B02", "B18"],
    # Nearby sections: the attached one's own claims and what it touches still hold.
    "B30": ["B01", "B02", "B19"],
    # Not yet, unrelated, background: what is answered today keeps being answered.
    **{b: ["B01", "B02", "B17", "B18", "B19", "B20", "B28", "B29"] for b in ("B31", "B04", "B05")},
    # In a pipeline or not: what links say (B18) keeps being said.
    "B37": ["B01", "B02", "B18"],
    # Several sections together: one section's facts, maps and place keep being said.
    **{b: ["B01", "B02", "B17", "B33", "B36"] for b in ("B38", "B39")},
    # One thing asked, one thing said: everything a section answers keeps being answered.
    # A pipeline as a whole: what a pipeline and its sections answer keeps being answered.
    "B41": ["B01", "B02", "B18", "B33", "B37", "B39"],
    # What a word means, how a thing is done: the not-implemented lines and the offer keep working.
    "B42": ["B01", "B10", "B28", "B31"],
    # Across the network: what an attached thing answers, and the not-implemented lines left, keep working.
    "B43": ["B01", "B02", "B31", "B39"],
    "B40": ["B01", "B02", "B17", "B19", "B20", "B33", "B36", "B37"],
}
LABELS = ("agent-draft", "person")
# What a case is about, for the report's "by kind" (plan 2026-12-06): its key and its words.
KINDS = {
    "one_section": "One section",
    "several_sections": "Several sections",
    "network": "The network",
    "help": "Help and scope",
    "search": "Search",
    "changes": "Changes",
    "conversation": "Conversation",
}
# Behaviours about searching with cite: their cases always run with the fake cite.
SEARCHING = frozenset({"B21", "B22", "B23", "B24", "B25", "B26", "B27"})
MUST_KEYS = {
    "first_kind",
    "kinds",
    "refs",
    "unknown",
    "fixed_line",
    "tools",
    "text",
    # Searching with cite: how many bundles store took, and what reached cite last.
    "writes",
    "cite_sent",
    # How the answer reads: at most this many statements; whether it says it is about
    # the things of the person's last question (a follow-up).
    "max_statements",
    "carried",
}
MUST_NOT_KEYS = {"kinds", "refs", "tools", "text", "cite"}


@dataclass(frozen=True)
class Case:
    id: str
    behaviour: str
    world: str
    question: dict[str, Any]
    must: dict[str, Any] = field(default_factory=dict)
    must_not: dict[str, Any] = field(default_factory=dict)
    split: str = "dev"
    # The earlier behaviour this case keeps passing, if that is why it is here.
    keeps: str | None = None
    labeled_by: str = "agent-draft"
    note: str = ""
    # One of KINDS, and the scenario it covers (`A1`, `J-2`; evals/scenarios.md).
    kind: str | None = None
    scenario: str | None = None
    # Earlier questions on the same thread, asked before `question` (same shape).
    turns: list[dict[str, Any]] = field(default_factory=list)
    # The fake cite's scripts for this case's searches, in order (evals/world.py).
    # Any case with turns or a script runs with the fake cite and a proposal client.
    cite: list[str] = field(default_factory=list)
    # A search offered in an answer is started as Studio does when its Search is pressed
    # (the action search), and the case is judged on both turns. False: judge the offer.
    press_search: bool = True

    @property
    def searches(self) -> bool:
        return bool(self.turns or self.cite) or self.behaviour in SEARCHING

    @property
    def acts(self) -> bool:
        """A button is pressed in it (an action): it runs with a proposal client."""
        return any(q.get("action") for q in (self.question, *self.turns))

    @property
    def example_id(self) -> str:
        """A stable id for the LangSmith dataset, so a re-sync updates and never copies."""
        return str(uuid.uuid5(NAMESPACE, self.id))


def claim_id(world: dict[str, Any], selector: str) -> str:
    """`s03.owner.candidate` or `s05.operator.accepted#1` to a claim id."""
    selector, _, nth = selector.partition("#")
    code, attribute, status = selector.split(".")
    claims = [
        c
        for c in world["features"][world["codes"][code]]["claims"]
        if c["attribute_key"] == attribute and c["status"] == status
    ]
    return claims[int(nth or 0)]["id"]


def question_for(
    case: Case, world: dict[str, Any], question: dict[str, Any] | None = None
) -> dict[str, Any]:
    """The question as Studio sends it, with the world's codes turned into store ids."""
    question = question if question is not None else case.question
    about = []
    for item in question.get("about", []):
        if "id" in item:  # a literal id, for a thing store no longer has
            about.append({"kind": item["kind"], "id": item["id"], "on": None})
        elif item["kind"] == "claim":
            # As Studio sends it: the claim, and the section it is on.
            code, attribute = item["code"].split(".")[:2]
            on = {"sectionId": world["codes"][code], "pipelineId": None, "attribute": attribute}
            about.append({"kind": "claim", "id": claim_id(world, item["code"]), "on": on})
        else:
            about.append({"kind": item["kind"], "id": world["codes"][item["code"]], "on": None})
    out = {"words": question["words"], "about": about, "network": "gas"}
    if question.get("action"):
        action = dict(question["action"])
        if "section_ids" in action:  # the world's codes, as for `about`
            action["section_ids"] = [world["codes"].get(c, c) for c in action["section_ids"]]
        out["action"] = action
    return out


def _check(case: Case) -> None:
    world = load_world(case.world)  # KeyError unless evals/world.py makes it
    assert case.split in SPLITS and case.labeled_by in LABELS, case.id
    assert case.kind is None or case.kind in KINDS, case.id
    assert case.id.startswith(case.behaviour + "-"), case.id
    assert set(case.must) <= MUST_KEYS and set(case.must_not) <= MUST_NOT_KEYS, case.id
    assert case.must or case.must_not, f"{case.id} checks nothing"
    question_for(case, world)
    for turn in case.turns:
        question_for(case, world, turn)
    from evals.world import SCRIPTS

    assert all(name in SCRIPTS for name in case.cite), case.id
    for selector in [*case.must.get("refs", []), *case.must_not.get("refs", [])]:
        claim_id(world, selector)
    for unknown in case.must.get("unknown", []):
        assert unknown["feature"] in world["codes"], case.id


def load(behaviours: list[str] | None = None, split: str | None = None) -> list[Case]:
    cases = []
    for path in sorted(CASES.glob("B*.jsonl")):
        for line in path.read_text().splitlines():
            if not line.strip():
                continue
            case = Case(**json.loads(line))
            assert case.behaviour == path.stem, f"{case.id} is in the wrong file"
            _check(case)
            cases.append(case)
    ids = [c.id for c in cases]
    assert len(ids) == len(set(ids)), "two cases share an id"
    wanted = set(behaviours or [])
    for behaviour in behaviours or []:
        wanted.update(KEEPS.get(behaviour, []))
    return [
        c
        for c in cases
        if (not wanted or c.behaviour in wanted) and (not split or c.split == split)
    ]
