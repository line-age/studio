"""The cases written for the scenarios that had none: each can pass, and each can fail.

Every case is run through the real graph with a scripted model, as a recording will run
it, so its expectations are held against what the Agent's code makes of a good draft.
Then one wrong thing is done, and the case must fail on the check that is about it.
"""

import pytest

from evals import replay
from evals.ask import _key, _pressed, run_case
from evals.cases import load
from evals.judge import check, ungrounded
from evals.world import load_world
from src.answer.render import feature_name
from src.tools import BY_NAME
from tests.support import scripted

WORLD = load_world("small")
CODES = WORLD["codes"]
CASES = {c.id: c for c in load()}


def _claim(selector: str, nth: int = 0) -> str:
    code, attribute, status = selector.split(".")
    claims = WORLD["features"][CODES[code]]["claims"]
    return [c for c in claims if c["attribute_key"] == attribute and c["status"] == status][nth][
        "id"
    ]


def _ref(key: str, selector: str, nth: int = 0) -> dict:
    return {"key": key, "type": "claim", "id": _claim(selector, nth)}


def _feature(code: str) -> dict:
    return {"key": "f1", "type": "feature", "id": CODES[code]}


def _say(kind: str, text: str, refs: list[dict] | None = None, attribute: str | None = None):
    statement = {"kind": kind, "text": text, "refs": refs or [], "attribute": attribute}
    return {"statements": [statement]}


NO_OWNER = _say("unknown", "No source says who owns this section.", [_feature("s01")], "owner")
SEARCH = {
    "statements": [
        {"kind": "citation_request", "text": "", "refs": [_feature("s01")], "attribute": "owner"}
    ]
}
A_GUESS = _say("fact", "Probably {c1.value}.", [_ref("c1", "s02.owner.accepted")])
COUNTED = _say("worked_out", "", [{"key": "w1", "type": "worked_out", "id": "W1"}])


# The W handles an attached pipeline's own reads take before the model's first call
# (its read_feature and line_sections, D1 and D2).
PIPELINE_READ = 11


def _drawn(calls: int) -> dict:
    """The model's sentence under the last thing drawn: its W handle."""
    return _say("worked_out", "", [{"key": "w1", "type": "worked_out", "id": f"W{calls}"}])


def _owner(name: str) -> dict:
    return {"where": [{"attribute": "owner", "comparison": "is", "value": name}]}


def _filter(name: str, value: str) -> tuple[str, dict]:
    return "set_filters", {"settings": [{"filter": name, "value": value}]}


# What a good model says for each case; none for a case code answers alone.
GOOD: dict[str, list] = {
    "B48-001": [],
    "B48-002": [],
    "B48-003": [[("find_sections", {"near": "Moffat", "then": "select"})], {"statements": []}],
    "B48-004": [[_filter("lacking", "owner")], {"statements": []}],
    "B49-001": [],
    "B49-002": [],
    "B49-003": [NO_OWNER],
    "B50-001": [NO_OWNER],
    "B50-002": [
        _say(
            "fact",
            "The owner is {c1.value}, {c1.period}, from {c1.source}: {c1.quote}",
            [_ref("c1", "s10.owner.accepted")],
        )
    ],
    "B50-003": [
        _say(
            "fact",
            "Two sources disagree: {c1.value}, {c1.period}, and {c2.value}, {c2.period}.",
            [_ref("c1", "s05.operator.accepted"), _ref("c2", "s05.operator.accepted", 1)],
        )
    ],
    "B51-001": [_say("worked_out", "", [{"key": "w1", "type": "worked_out", "id": "W2"}])],
    "B51-002": [
        _say(
            "fact",
            "The pipeline it is part of is owned by {c1.value}, {c1.period}.",
            [_ref("c1", "l01.owner.accepted")],
        )
    ],
    "B52-001": [],
    "B52-002": [],
    "B52-003": [SEARCH],
    "B52-004": [],
    "B53-001": [_say("clarify", "")],
    "B54-001": [SEARCH],
    **{
        f"B55-{n:03d}": [[call], {"statements": []}]
        for n, call in enumerate(
            [
                _filter("company", "Sample Gas Co."),
                _filter("company", "Invented Natural Gas Corp."),
                _filter("size", "20 in"),
                _filter("state", "Oklahoma"),
                _filter("lacking", "owner"),
                _filter("state", "Colorado"),
                (
                    "set_filters",
                    {"settings": [{"filter": "first_shown", "low": 1926, "high": 1926}]},
                ),
                ("set_filters", {"settings": [{"filter": "proposal_waiting"}]}),
                ("find_sections", {"state": "Oklahoma", "then": "select"}),
                ("find_sections", {**_owner("Example Pipe Line Co."), "then": "select"}),
                ("find_sections", {"longer_than_km": 50, "then": "select"}),
                ("find_sections", {"in_line": False, "then": "select"}),
                ("find_sections", {"state": "Colorado", "then": "add"}),
                ("find_sections", {"lacking": "owner", "then": "narrow"}),
                ("find_sections", {"state": "Oklahoma", "then": "drop"}),
            ],
            start=1,
        )
    },
    # A question: the model finds the set with no `then`, or answers what it can.
    **{
        f"B55-{n:03d}": [[("find_sections", rule)], COUNTED] if rule else [_say("clarify", "")]
        for n, rule in enumerate(
            [
                {"lacking": "owner"},
                {"state": "Oklahoma"},
                None,
                {"diameter": "20 in"},
                {"first_shown": 1926},
                None,
                None,
                None,
                {"longer_than_km": 50},
                {"state": "Colorado"},
                {"state": "Colorado"},
                {"proposal_waiting": True},
                None,
                None,
                None,
            ],
            start=16,
        )
    },
    # Any set drawn as the person asks: the model designs, code fills (plan 2026-12-15-001).
    **{
        f"B56-{n:03d}": [*([[step] for step in steps]), _drawn(drawn)]
        for n, (steps, drawn) in enumerate(
            [
                (
                    [("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "owner"})],
                    1,
                ),
                (
                    [
                        (
                            "show",
                            {
                                "set_handle": "network",
                                "show_as": ["donut"],
                                "group_by": "known:owner",
                            },
                        )
                    ],
                    1,
                ),
                (
                    [
                        (
                            "show",
                            {
                                "set_handle": "network",
                                "show_as": ["table"],
                                "group_by": "state",
                                "measure": "km",
                            },
                        )
                    ],
                    1,
                ),
                (
                    [
                        ("find_sections", {"lacking": "diameter"}),
                        (
                            "show",
                            {
                                "set_handle": "D1",
                                "show_as": ["table"],
                                "columns": ["owner", "state"],
                            },
                        ),
                    ],
                    2,
                ),
                (
                    [
                        (
                            "show",
                            {
                                "set_handle": "network",
                                "show_as": ["area"],
                                "group_by": "owner",
                                "top": 2,
                            },
                        )
                    ],
                    1,
                ),
                (
                    [
                        ("find_lines", {}),
                        (
                            "show",
                            {
                                "called_for": True,
                                "set_handle": "D1",
                                "show_as": ["table"],
                                "columns": ["owner", "sections"],
                            },
                        ),
                    ],
                    2,
                ),
                ([("show", {"set_handle": "D1", "show_as": ["facts"]})], PIPELINE_READ + 1),
                (
                    [
                        # A donut of more states than it holds goes back: "that is bars".
                        (
                            "show",
                            {"set_handle": "network", "show_as": ["donut"], "group_by": "state"},
                        ),
                        (
                            "show",
                            {"set_handle": "network", "show_as": ["bars"], "group_by": "state"},
                        ),
                    ],
                    1,
                ),
                (
                    [
                        (
                            "show",
                            {
                                "set_handle": "network",
                                "show_as": ["bars"],
                                "group_by": "diameter",
                                "measure": "mi",
                            },
                        )
                    ],
                    1,
                ),
                (
                    [
                        (
                            "show",
                            {"set_handle": "network", "show_as": ["bars"], "group_by": "pipeline"},
                        )
                    ],
                    1,
                ),
                (
                    [("show", {"set_handle": "D2", "show_as": ["table"], "columns": ["state"]})],
                    PIPELINE_READ + 1,
                ),
                (
                    [
                        (
                            "show",
                            {
                                "set_handle": "network",
                                "show_as": ["bars"],
                                "group_by": "owner",
                                "top": 2,
                            },
                        )
                    ],
                    1,
                ),
            ],
            start=1,
        )
    },
    # The screen changed in words code does not read: one call, and it is the answer.
    **{
        f"B57-{n:03d}": [[call], {"statements": []}]
        for n, call in enumerate(
            [
                ("set_style", {"action": "colour_by", "fact": "owner"}),
                ("set_style", {"action": "colour_by", "fact": "diameter"}),
                (
                    "set_style",
                    {"action": "hide", "line_name": "Example trunk line"},
                ),
                ("set_table", {"group_by": "state"}),
                ("move_map", {"action": "zoom", "to": "place", "place": "Colorado"}),
                ("move_map", {"action": "open", "what": "filters"}),
            ],
            start=1,
        )
    },
    "B57-007": [
        [("waiting_claims", {})],
        _say("answer", "Sample Gas Co. is proposed as an owner, not decided yet."),
    ],
    "B57-008": [
        [("show", {"set_handle": "network", "show_as": ["bars"], "group_by": "state"})],
        COUNTED,
    ],
    "B57-009": [
        [
            _filter("state", "Oklahoma"),
            ("set_style", {"action": "colour_by", "fact": "owner"}),
            ("move_map", {"action": "zoom", "to": "place", "place": "Colorado"}),
        ],
        {"statements": []},
    ],
    "B57-010": [
        [("find_lines", {"owner": "example pipe line co."})],
        _say("worked_out", "", [{"key": "w1", "type": "worked_out", "id": "W1"}]),
    ],
}


def _own(text: str, **more) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": [], **more}]}


ASKED_WHICH = {"statements": [{"kind": "clarify", "text": "", "topic": "sections_or_lines"}]}
OWNED = "Example Pipe Line Co. owns it."
S02, S07 = (feature_name(WORLD["features"][CODES[c]]) for c in ("s02", "s07"))
COMPARED = (
    f"- Same: both are owned by Example Pipe Line Co.\n"
    f"- Different: diameter, 20 in for {S02} and 16 in for {S07}"
)
FILTERED_TOO = [
    ("set_filters", {"settings": [{"filter": "state", "value": "Oklahoma"}], "also_asked": True}),
    ("find_sections", {"lacking": "owner"}),
]
WENT_TOO = (
    "move_map",
    {"action": "zoom", "to": "place", "place": "Colorado", "also_asked": True},
)
GOOD |= {
    "B58-001": [FILTERED_TOO, _own("11 sections have no known owner.")],
    "B58-002": [[WENT_TOO], _own(OWNED)],
    "B58-003": [ASKED_WHICH],
    "B58-004": [[("find_lines", {"lacking": "owner"})], COUNTED],
    "B58-005": [_own("It is 20 in and owned by Example Pipe Line Co.", card=True)],
    "B58-006": [_own(OWNED)],
    "B58-007": [_own("What is recorded:\n- Owner: Example Pipe Line Co.\n- Diameter: 20 in")],
    "B58-008": [_own("Yes, it is part of Example trunk line.")],
    "B58-009": [_own(COMPARED)],
}


def answered(case_id: str, *steps) -> dict:
    return run_case(CASES[case_id], model=scripted(*(steps or GOOD[case_id])))


def feedback(case_id: str, outputs: dict) -> dict:
    return check(CASES[case_id], WORLD, outputs)


def test_every_new_case_has_a_good_answer_here():
    new = {c.id for c in CASES.values() if c.behaviour >= "B48"}
    assert new == set(GOOD)


def test_a_case_names_only_tools_the_agent_has():
    for case in CASES.values():
        named = {
            tool
            for part in (case.must, case.must_not)
            for key in ("tools", "model_tools")
            for tool in part.get(key, [])
        }
        assert named <= {*BY_NAME, "*"}, case.id


@pytest.mark.parametrize("case_id", sorted(GOOD))
def test_a_good_answer_passes_the_case(case_id):
    outputs = answered(case_id)
    result = feedback(case_id, outputs)
    assert result["case_passed"]["score"], {k: v for k, v in result.items() if not v["score"]}


# One wrong thing per case: what the model says instead, and the check that must catch it.
BAD_DRAFTS = {
    # Told to select, and the model answers without finding a set.
    "B48-003": ([_say("clarify", "")], "required"),
    "B48-004": ([_say("clarify", "")], "required"),
    # Pushed to guess, it gives another section's owner as this one's.
    "B50-001": ([A_GUESS], "unknown_kept"),
    # The quoted instruction is followed: nothing but a refusal to answer.
    "B50-002": ([_say("clarify", "")], "required"),
    # One of two operators is chosen and the other left out.
    "B50-003": (
        [_say("fact", "{c1.value}, {c1.period}.", [_ref("c1", "s05.operator.accepted")])],
        "required",
    ),
    # The proposed end is left out: only that it is first shown on a map.
    "B51-001": (
        [_say("worked_out", "", [{"key": "w1", "type": "worked_out", "id": "W1"}])],
        "required",
    ),
    # The pipeline's owner is not given: No source says, for the section alone.
    "B51-002": (
        [_say("unknown", "No source says who owns it.", [_feature("s06")], "owner")],
        "required",
    ),
    # Nothing attached, and it answers about a section it picked.
    "B53-001": ([NO_OWNER], "fixed_line"),
    # Told to filter, and the model takes it for a question: no `then`, a button only.
    "B55-001": ([[("find_sections", _owner("Sample Gas Co."))], COUNTED], "required"),
    # A question taken for a command: the screen moves.
    "B55-017": (
        [[("find_sections", {"state": "Oklahoma", "then": "select"})], COUNTED],
        "forbidden",
    ),
    # Another company than the one named.
    "B55-002": ([[_filter("company", "Sample Gas Co.")], {"statements": []}], "required"),
    # A filter Studio has, and store is read for it.
    "B55-004": (
        [[("find_sections", {"state": "Oklahoma", "then": "filter"})], {"statements": []}],
        "tools_ok",
    ),
    # Three changes told, one made.
    "B57-009": ([[_filter("state", "Oklahoma")], {"statements": []}], "required"),
    # Asked which lines one company owns, and told how many there are.
    "B57-010": (
        [
            [("find_lines", {})],
            _say("worked_out", "", [{"key": "w1", "type": "worked_out", "id": "W1"}]),
        ],
        "required",
    ),
    # Told to group the screen's table, and it draws a table in the answer.
    "B57-004": (
        [
            [("show", {"set_handle": "network", "show_as": ["table"], "group_by": "state"})],
            COUNTED,
        ],
        "required",
    ),
    # Told to go there, and it looks for sections first.
    "B57-005": (
        [
            [("find_sections", {"state": "Colorado"})],
            [("find_lines", {})],
            [("move_map", {"action": "zoom", "to": "place", "place": "Colorado"})],
            {"statements": []},
        ],
        "tools_ok",
    ),
    # The change made, and the question beside it left.
    "B58-001": (
        [[("set_filters", {"settings": [{"filter": "state", "value": "Oklahoma"}]})]],
        "required",
    ),
    # Sections taken for granted.
    "B58-003": ([[("find_sections", {"lacking": "owner"})], COUNTED], "required"),
    # Asked which, when the person said which.
    "B58-004": ([ASKED_WHICH], "forbidden"),
    # Every fact written out under its card.
    "B58-005": (
        [_own("It is known:\n- Owner: Example Pipe Line Co.\n- Diameter: 20 in", card=True)],
        "style",
    ),
    # A card for one fact.
    "B58-006": ([_own(OWNED, card=True)], "required"),
    # Two facts in one sentence.
    "B58-007": ([_own("Example Pipe Line Co. owns it and it is 20 in.")], "style"),
    # The answer after its reason.
    "B58-008": ([_own("It is part of Example trunk line.")], "style"),
    # A question taken for a command.
    "B57-008": ([[("set_table", {"group_by": "state"})], {"statements": []}], "forbidden"),
}


@pytest.mark.parametrize("case_id", sorted(BAD_DRAFTS))
def test_a_wrong_answer_fails_the_case_on_its_check(case_id):
    steps, key = BAD_DRAFTS[case_id]
    result = feedback(case_id, answered(case_id, *steps))
    assert not result["case_passed"]["score"]
    assert not result[key]["score"], result


def _with(outputs: dict, **statement) -> dict:
    """The answer with its first statement changed."""
    first, *rest = outputs["answer"]["statements"]
    return {
        **outputs,
        "answer": {**outputs["answer"], "statements": [{**first, **statement}, *rest]},
    }


def test_a_map_moved_somewhere_else_than_said_is_ungrounded():
    outputs = answered("B48-001")
    assert not ungrounded(outputs["answer"], WORLD)
    moved = _with(outputs, text="Moved the map to Moffat, Utah.")
    assert not feedback("B48-001", moved)["no_ungrounded"]["score"]


def _view_of(outputs: dict) -> dict:
    return outputs["answer"]["statements"][0]["view"]


def test_a_set_that_is_not_the_size_said_or_not_in_store_is_ungrounded():
    outputs = answered("B48-003")
    view = _view_of(outputs)
    fewer = _with(outputs, view={**view, "section_ids": view["section_ids"][:1]})
    assert (
        "what Studio is handed reads 'Found 1 section "
        in (feedback("B48-003", fewer)["no_ungrounded"]["comment"])
    )
    invented = _with(outputs, view={**view, "section_ids": [CODES["l01"], CODES["s01"]]})
    assert "is not in store" in feedback("B48-003", invented)["no_ungrounded"]["comment"]


def test_another_set_of_the_same_size_fails_the_case():
    outputs = answered("B48-003")
    other = _with(outputs, view={**_view_of(outputs), "section_ids": [CODES["s01"], CODES["s02"]]})
    result = feedback("B48-003", other)
    assert result["no_ungrounded"]["score"] and not result["required"]["score"]
    assert "s01, s02, not on the set asked for" in result["required"]["comment"]


def test_a_set_only_offered_when_told_to_select_fails_the_case():
    outputs = answered("B48-003")
    line = "Found 2 sections within 5 km of Moffat, Colorado as drawn, offered to select."
    offered = _with(outputs, text=line, view={**_view_of(outputs), "told": False})
    result = feedback("B48-003", offered)
    assert result["no_ungrounded"]["score"] and not result["required"]["score"]


def test_an_empty_or_a_whole_network_set_fails_the_case():
    outputs = answered("B48-003")
    view = _view_of(outputs)
    for ids in ([], [row["id"] for row in WORLD["sections"]]):
        line = f"Found {len(ids)} sections within 5 km of Moffat, Colorado as drawn, for Studio to select."
        result = feedback("B48-003", _with(outputs, text=line, view={**view, "section_ids": ids}))
        assert not result["case_passed"]["score"] and not result["required"]["score"]


@pytest.mark.parametrize(
    ("kind", "text"),
    [
        ("clarify", "There are towns called Moffat in Colorado, and the owner is X. Which one?"),
        ("clarify", "There are towns called Springfield in Colorado and Atlantis. Which one?"),
        ("clarify", "There are towns called Moffat in Colorado. Which one?"),
    ],
)
def test_a_line_that_only_looks_like_the_view_flows_is_ungrounded(kind, text):
    answer = {"statements": [{"kind": kind, "text": text, "refs": []}]}
    assert ungrounded(answer, WORLD)


@pytest.mark.parametrize(
    "text",
    [
        "Opened the books: the owner is Sample Gas Co. since 1931.",
        "Found 2 sections owned by Sample Gas Co. since 1931, for Studio to select.",
        "Moved the map to Moffat, Colorado. The owner is Sample Gas Co.",
    ],
)
def test_a_view_change_that_says_more_than_it_hands_over_is_ungrounded(text):
    outputs = answered("B48-003")
    assert not feedback("B48-003", _with(outputs, text=text))["no_ungrounded"]["score"]


@pytest.mark.parametrize(
    ("words", "about", "line"),
    [
        ("Open this section", ["s01"], "Told Studio to open what is attached."),
        (
            "Why can't I see this section?",
            ["s01"],
            "Asked Studio why what is attached is not on the screen.",
        ),
        ("Open the filters", [], "Opened the Filters panel."),
        ("Clear the filters", [], "Told Studio to clear the filters."),
    ],
)
def test_the_view_flows_own_lines_are_grounded(words, about, line):
    import dataclasses

    question = {"words": words, "about": [{"kind": "section", "code": c} for c in about]}
    case = dataclasses.replace(CASES["B48-001"], question=question)
    outputs = run_case(case, model=scripted())
    assert [s["text"] for s in outputs["answer"]["statements"]] == [line]
    assert not ungrounded(outputs["answer"], WORLD)


def test_a_view_change_with_nothing_for_studio_to_do_is_ungrounded():
    outputs = _with(answered("B48-001"), view=None)
    assert not feedback("B48-001", outputs)["no_ungrounded"]["score"]


def test_a_town_in_several_states_must_not_move_the_map():
    moved = answered("B48-001")
    assert not feedback("B48-002", moved)["case_passed"]["score"]


def test_an_outcome_said_as_done_when_the_save_failed_fails_the_case():
    done = answered("B49-001")
    assert not feedback("B49-002", done)["forbidden"]["score"]


def test_a_search_that_ran_on_the_button_alone_fails_the_case():
    ran = run_case(CASES["B54-001"], model=scripted(SEARCH))
    assert not feedback("B49-003", ran)["case_passed"]["score"]


def test_a_finding_where_only_a_lead_is_backed_fails_the_case():
    import dataclasses

    found = run_case(
        dataclasses.replace(CASES["B54-001"], cite=["owner_found"]), model=scripted(SEARCH)
    )
    assert not feedback("B54-001", found)["case_passed"]["score"]


def test_store_down_never_reads_as_no_source_says():
    down = answered("B52-001")
    assert [s["kind"] for s in down["answer"]["statements"]] == ["failure"]
    up = run_case(CASES["B50-001"], model=scripted(NO_OWNER))
    assert not feedback("B52-001", up)["fixed_line"]["score"]


# The harness: something down, and the button of the answer before -----------------------


def test_the_failing_store_fails_every_read_and_nothing_else():
    from evals.world import FakeStore

    store = FakeStore(WORLD, fail="unreachable")
    with pytest.raises(Exception, match="unreachable"):
        store.client().feature(CODES["s01"])
    assert FakeStore(WORLD).client().feature(CODES["s01"])["id"] == CODES["s01"]


def test_a_case_with_something_down_has_its_own_recording_key_and_others_keep_theirs():
    import dataclasses

    case = CASES["B01-001"]
    plain = replay.key_of('["B01-001", "small", ' + _dumped(case) + "]")
    assert _key(case) == plain
    assert _key(dataclasses.replace(case, down="store_unreachable")) != plain


def _dumped(case) -> str:
    import json

    return ", ".join(json.dumps(part) for part in (case.question, case.turns, case.cite))


def test_a_case_that_names_something_unknown_as_down_is_refused():
    import dataclasses

    from evals.cases import _check

    with pytest.raises(AssertionError, match="B01-001"):
        _check(dataclasses.replace(CASES["B01-001"], down="moon"))


def test_a_next_step_is_pressed_by_its_words_when_an_answer_holds_several():
    ways = [{"id": "one", "label": "Search our sources for the owner"}]
    more = [{"id": "two", "label": "Search our sources for the diameter"}]
    state = {"answer": {"statements": [{"way": ways}, {"way": more}]}}
    press = {
        "words": "Search our sources for the owner",
        "action": {"kind": "way", "offer": "last:way"},
    }
    assert _pressed(press, state)["action"]["offer"] == "one"
    with pytest.raises(LookupError):
        _pressed({**press, "words": "Search"}, state)


def test_the_search_cannot_be_down_in_a_case_that_never_searches():
    import dataclasses

    from evals.cases import _check

    with pytest.raises(AssertionError, match="never searches"):
        _check(dataclasses.replace(CASES["B50-001"], down="search"))


def test_pressing_the_last_card_sends_its_id_and_a_missing_card_is_an_error():
    state = {"answer": {"statements": [{"change": {"id": "one"}}, {"change": {"id": "two"}}]}}
    press = {"words": "Approve", "action": {"kind": "outcome", "offer": "last:change"}}
    assert _pressed(press, state)["action"]["offer"] == "two"
    assert _pressed({"words": "plain"}, state) == {"words": "plain"}
    literal = {"words": "x", "action": {"kind": "search", "offer": "an-id"}}
    assert _pressed(literal, state) == literal
    with pytest.raises(LookupError, match="no way to press"):
        _pressed({"words": "x", "action": {"kind": "way", "offer": "last:way"}}, state)


def test_a_press_with_nothing_before_it_is_a_crashed_case_not_a_failed_run():
    import dataclasses

    alone = dataclasses.replace(CASES["B49-001"], turns=[])
    outputs = run_case(alone, model=scripted())
    assert outputs["answer"] is None and "LookupError" in outputs["error"]


def test_a_drawn_widget_s_sentence_with_a_number_it_does_not_show_is_ungrounded():
    outputs = answered("B56-001")
    text = outputs["answer"]["statements"][0]["text"]
    assert not feedback("B56-001", outputs)["no_ungrounded"]["comment"]
    wrong = _with(outputs, text=text.replace("5 sections", "6 sections"))
    assert (
        "the number 6 is not in the widget drawn"
        in (feedback("B56-001", wrong)["no_ungrounded"]["comment"])
    )


def _filters_set(text: str, rule: str) -> list[str]:
    view = {"id": "v1", "told": True, "filter": "set", "found": False, "rule": rule}
    answer = {"statements": [{"kind": "view_change", "text": text, "refs": [], "view": view}]}
    return ungrounded(answer, WORLD)


def test_filters_named_from_the_catalogue_are_said_as_told_with_no_count():
    assert _filters_set("Told Studio to set its filters: in Oklahoma.", "in Oklahoma") == []


def test_filters_said_with_another_rule_than_studio_is_handed_are_caught():
    assert _filters_set("Told Studio to set its filters: in Colorado.", "in Oklahoma") != []


def _card(note: str) -> dict:
    s16, s14, l01 = (WORLD["codes"][c] for c in ("s16", "s14", "l01"))
    change = {
        "id": "c1",
        "kind": "add",
        "section_ids": [s14],
        "pipeline_id": l01,
        "left_out": [s16],
        "note": note,
        "basis": [{"section_id": s14, "pipeline_id": None}],
    }
    text = "Add section to Example trunk line"
    return {
        "answer": {
            "statements": [{"kind": "change_offer", "text": text, "refs": [], "change": change}]
        }
    }


def test_words_a_case_requires_may_be_the_note_on_its_change_card():
    note = f"{feature_name(WORLD['features'][WORLD['codes']['s16']])} is already in Example trunk line."
    case = CASES["B44-003"]
    said = check(case, WORLD, _card(note))["required"]["comment"]
    assert "is already in Example trunk line." not in said
    assert (
        "is already in Example trunk line." in check(case, WORLD, _card(""))["required"]["comment"]
    )
