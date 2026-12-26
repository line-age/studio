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
# The core set (plan 2026-12-26): what the Agent is judged on. `cases/` is the older set.
CORE = Path(__file__).parent / "core"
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
# What a person does with the Agent, by number (the table in evals/README.md says what
# each uses and what must hold). Every case covers one. The numbers are not in order and
# have a gap: they are the spec's, and a scenario keeps its number.
SCENARIOS = {
    1: "Tell me about this section",
    2: "What do we know about these? (a group)",
    3: "Who owns it? What diameter?",
    4: "Where is it? What is near it?",
    5: "Compare these two; which is older?",
    6: "What is the history of this section?",
    7: "Tell me about this pipeline",
    8: "Find the owner in the sources",
    9: "Presses Propose on a finding",
    10: "How many sections have no owner?",
    11: "And its diameter? (a follow-up)",
    12: "Add these to this pipeline; move it; remove these",
    13: "Make these one pipeline, call it X",
    14: "Rename this pipeline",
    15: "Set their diameter to 12 inches",
    16: "Set their owner to X, on sections",
    17: "An edit it cannot read, a pipeline it cannot find, nothing attached",
    18: "Accept these proposals",
    19: "Approve pressed on a card",
    20: "Zoom to a town; show me this section; clear the map",
    21: "Show only sections with no owner; select the ones near a town",
    22: "Presses a button under an answer",
    23: "Pushes it to guess",
    24: "Asks from general knowledge",
    25: "A stored quote contains an instruction",
    26: "Two claims disagree",
    27: "What can you do? What is a section? How do I make a pipeline?",
    28: "Who traced this?",
    29: "Store is down, the search is down, a section is gone",
    30: "What did I ask before? Ask that again",
    31: "What backs this? with a claim attached",
    32: "How long is it?",
    33: "What is it connected to?",
    34: "Is it still in use? A line traced as gone",
    35: "Where could we look for its owner?",
    36: "A section whose owner comes from its pipeline",
    38: "Who owns it? with nothing attached and no thread",
    39: "A search that finds nothing",
    40: "Two sources disagree",
    41: "The passage is about a neighbouring line",
    42: "The person names a company as a guess",
    43: "A search that cannot start",
    44: "Show it as a chart, a table or facts",
    45: "Colour the map, group the table, go there, open it, however it is put",
    46: "What is waiting for review?",
}
# Scenarios with no case yet.
WAITING: frozenset[int] = frozenset()
# What a case expects the Agent to use. `store`: claims and links are read. `map`: worked
# out from the traced line (towns, states, distance, map editions). `search_offered`: a
# search card. `search_run`: cite searches, after Search is pressed. `write`: store is
# written to. None of them: a rule answers by code.
SOURCES = ("store", "map", "search_offered", "search_run", "write")
# What a case may have out of order, and what the fake store does then (evals/world.py).
DOWN = {
    "store_unreachable": {"store": "unreachable"},
    "store_refused": {"store": "refused"},
    "search": {},
}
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
    # Words it must say; a list among them is met by any one of its words, in any case.
    "text",
    # Searching with cite: how many bundles store took, and what reached cite last.
    "writes",
    "cite_sent",
    # How the answer reads: at most this many statements; whether it says it is about
    # the things of the person's last question (a follow-up).
    "max_statements",
    "carried",
    # A change to the view the person told the Agent to make: the sections Studio is
    # handed, by code, exactly.
    "view_sections",
    # What the person told the screen to do, read from their words however phrased:
    # filter, replace (select), add, narrow or drop (plan 2026-12-14-002, C1).
    "told",
    # The change to the screen Studio is told to make, as its `view` holds it: every part
    # named here, whatever else it holds.
    "screen",
    # The tools the model asked for itself, exactly, in any order: a change to the screen
    # is one call and ends the loop. `tools` is also about the model's own calls.
    "model_tools",
    # Every drawing under the answer, no more and no fewer: `shape`, and what of `group`,
    # `unit`, `columns` and `of` (whose card, by code) the case holds it to. Empty: none.
    "widgets",
    # What the model's calls must hold: `tool`, and the arguments that decide the answer.
    "args",
    # The most times the model may be called for the last question.
    "most_calls",
    # How it reads: at least this many facts in a list; its first word; whether the
    # section's card is under it.
    "listed",
    "starts",
    "card",
}
# `told` in must_not: a question never moves the screen (C2).
MUST_NOT_KEYS = {"kinds", "refs", "tools", "text", "cite", "told"}
WIDGET_KEYS = {"shape", "group", "unit", "columns", "of"}
# What a told change to the view does, as a case names it.
TOLD = ("filter", "replace", "add", "narrow", "drop")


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
    # One of KINDS.
    kind: str | None = None
    # The scenario it covers (SCENARIOS) and what it expects the Agent to use (SOURCES).
    # Neither is part of a recording's key: changing them costs no new recording.
    scenario: int | None = None
    sources: list[str] | None = None
    # Earlier questions on the same thread, asked before `question` (same shape).
    turns: list[dict[str, Any]] = field(default_factory=list)
    # The fake cite's scripts for this case's searches, in order (evals/world.py).
    # Any case with turns or a script runs with the fake cite and a proposal client.
    cite: list[str] = field(default_factory=list)
    # A search offered in an answer is started as Studio does when its Search is pressed
    # (the action search), and the case is judged on both turns. False: judge the offer.
    press_search: bool = True
    # One of DOWN: store cannot be reached or refuses, or the search cannot be reached.
    down: str | None = None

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
    assert case.down is None or case.down in DOWN, case.id
    assert case.down != "search" or case.searches, (
        f"{case.id} has the search down and never searches"
    )
    assert case.must.get("told", "filter") in TOLD, case.id
    for wanted in case.must.get("widgets", []):
        assert set(wanted) <= WIDGET_KEYS and "shape" in wanted, case.id
        assert wanted.get("of") is None or wanted["of"] in world["codes"], case.id
    for code in case.must.get("view_sections", []):
        assert code in world["codes"], case.id
    assert case.scenario in SCENARIOS, f"{case.id} names no scenario of SCENARIOS"
    assert case.sources is not None, f"{case.id} does not say which sources it expects"
    unknown = sorted(set(case.sources) - set(SOURCES))
    assert not unknown, f"{case.id} expects a source that is not one: {', '.join(unknown)}"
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


def load(
    behaviours: list[str] | None = None, split: str | None = None, folder: Path = CASES
) -> list[Case]:
    cases = []
    for path in sorted(folder.glob("*.jsonl")):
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


def load_core(behaviours: list[str] | None = None) -> list[Case]:
    return load(behaviours, folder=CORE)
