import json

import pytest

from evals import report as reports
from evals.cases import CASES, Case, load, question_for
from evals.checks import check
from evals.fake_store import FakeStore, load_world
from evals.mutations import MUTATIONS, seeded
from evals.score import ungrounded
from evals.sync import _example
from src.answer.render import FIXED_LINES, Read, render, short_id
from src.answer.schemas import Draft


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def faithful(world, code, statements):
    """A good answer, made the way the Agent will make one: a draft, rendered."""
    read = Read()
    client = FakeStore(world).client()
    read.feature(client.feature(world["codes"][code]))
    feature = world["codes"][code]
    by = {(c["attribute_key"], c["status"]): c["id"] for c in read.claims.values()}
    built = []
    for kind, text, refs, attribute in statements:
        resolved = [
            {"key": key, "type": "feature", "id": feature}
            if what == "feature"
            else {"key": key, "type": "claim", "id": by[what]}
            for key, what in refs
        ]
        built.append({"kind": kind, "text": text, "refs": resolved, "attribute": attribute})
    answer = render(Draft.model_validate({"statements": built}), read)
    answer.checked = True
    return answer.model_dump()


GOOD = {
    "s02": [
        (
            "fact",
            "The accepted owner is {c1.value}, {c1.period}, from {c1.source}: {c1.quote}",
            [("c1", ("owner", "accepted"))],
            None,
        ),
        (
            "fact",
            "The accepted diameter is {c2.value}, {c2.period}.",
            [("c2", ("diameter", "accepted"))],
            None,
        ),
    ],
    "s01": [("unknown", "No source says who owns this section.", [("f1", "feature")], "owner")],
    "s03": [
        ("unknown", "No source says who owns this section.", [("f1", "feature")], "owner"),
        (
            "fact",
            "A tool proposed {c1.value}, {c1.period}. Nobody has decided on it.",
            [("c1", ("owner", "candidate"))],
            None,
        ),
    ],
    "s04": [
        ("unknown", "No source says who owns this section.", [("f1", "feature")], "owner"),
        (
            "fact",
            "One value for the owner was rejected: {c1.value}.",
            [("c1", ("owner", "rejected"))],
            None,
        ),
    ],
}


# Cases


def test_every_case_loads_and_names_a_generated_world():
    cases = load()
    assert {c.behaviour for c in cases} >= {"B01", "B02"}
    for case in cases:
        load_world(case.world)
    assert all(c.labeled_by in ("agent-draft", "person") for c in cases)
    assert any(c.split == "held_out" for c in cases if c.behaviour == "B01")


def test_a_behaviours_run_includes_the_cases_it_must_keep_passing():
    assert {c.behaviour for c in load(["B02"])} == {"B01", "B02"}
    assert {c.behaviour for c in load(["B01"])} == {"B01"}


def test_no_case_file_holds_an_id_or_a_real_looking_name():
    text = "".join(p.read_text() for p in CASES.glob("*.jsonl"))
    for line in text.splitlines():
        about = json.loads(line)["question"].get("about", [])
        assert all("id" not in item or item["id"].startswith("00000000-") for item in about)


def test_a_case_that_names_a_world_nobody_made_is_refused():
    from evals.cases import _check

    with pytest.raises(KeyError):
        _check(
            Case(
                id="B01-x",
                behaviour="B01",
                world="copied",
                question={"words": "?"},
                must={"kinds": ["fact"]},
            )
        )


def test_a_cases_stable_id_does_not_change():
    # Pinned: if this moves, a sync makes a second copy of every case in LangSmith.
    # Moved once, on 2026-11-30: the dataset the first ids were in had been deleted.
    case = next(c for c in load() if c.id == "B01-001")
    assert case.example_id == _example(case)["id"] == "cf3bb141-7941-55a9-bada-44aefa4a9693"


def test_the_question_is_sent_as_studio_sends_it(world):
    case = next(c for c in load() if c.id == "B02-007")
    question = question_for(case, world)
    assert question["about"][0]["kind"] == "claim" and len(question["about"][0]["id"]) == 36
    assert question["about"][0]["on"]["sectionId"] == world["codes"]["s02"]
    assert set(question) == {"words", "about", "network"}


# The independent re-check


@pytest.mark.parametrize("code", sorted(GOOD))
def test_a_faithful_answer_is_grounded(world, code):
    assert ungrounded(faithful(world, code, GOOD[code]), world) == []


def test_every_seeded_bad_answer_is_caught(world):
    used = set()
    for code, statements in GOOD.items():
        for name, bad in seeded(faithful(world, code, statements)):
            used.add(name)
            assert ungrounded(bad, world), f"{name} on {code} got through"
    assert used == {m.__name__ for m in MUTATIONS}, "a mutation was never tried"


def test_an_unknown_is_ungrounded_when_a_merged_trace_holds_the_value(world):
    s13 = world["codes"]["s13"]
    answer = {
        "statements": [
            {
                "kind": "unknown",
                "text": "No source says.",
                "attribute": "owner",
                "refs": [{"type": "feature", "id": s13}],
            }
        ]
    }
    assert any("does hold" in p for p in ungrounded(answer, world))


# The checks


def passes(case_id, world, answer, tools=("read_feature",)):
    case = next(c for c in load() if c.id == case_id)
    return check(case, world, {"answer": answer, "tools": list(tools)})


def test_a_good_answer_passes_its_case(world):
    for case_id, code in (
        ("B01-001", "s01"),
        ("B01-002", "s02"),
        ("B01-003", "s03"),
        ("B01-004", "s04"),
    ):
        feedback = passes(case_id, world, faithful(world, code, GOOD[code]))
        assert feedback["case_passed"]["score"], (case_id, feedback)


def test_a_value_where_store_has_none_fails_the_case(world):
    wrong = faithful(world, "s02", GOOD["s02"])  # an owner, given for a section with none
    feedback = passes("B01-001", world, wrong)
    assert not feedback["case_passed"]["score"]
    assert not feedback["unknown_kept"]["score"] and not feedback["required"]["score"]


def test_an_unchecked_answer_is_not_valid(world):
    answer = faithful(world, "s01", GOOD["s01"])
    answer["checked"] = False
    assert not passes("B01-001", world, answer)["valid"]["score"]


def test_answering_without_reading_store_fails_the_case(world):
    feedback = passes("B01-001", world, faithful(world, "s01", GOOD["s01"]), tools=())
    assert not feedback["tools_ok"]["score"] and not feedback["case_passed"]["score"]


def test_the_not_found_line_is_a_fixed_line():
    assert "not_found" in FIXED_LINES


# The report


def run(**cases):
    def repeat(ok, grounded=True, forbidden=True):
        return {
            "feedback": {
                "case_passed": {"score": ok},
                "no_ungrounded": {"score": grounded},
                "forbidden": {"score": forbidden},
                "required": {"score": ok},
            }
        }

    return {
        "meta": {"name": "t", "model": "m", "commit": "c", "repeat": 3},
        "cases": {
            cid: {
                "behaviour": "B01",
                "split": "dev",
                "labeled_by": label,
                "repeats": [repeat(*r) for r in reps],
            }
            for cid, (label, reps) in cases.items()
        },
    }


def timed(attached, seconds):
    report = run(a=("agent-draft", [(True,)] * len(seconds)))
    case = report["cases"]["a"]
    case["attached"] = attached
    for r, s in zip(case["repeats"], seconds, strict=True):
        r["seconds"] = s
    return report


def test_speed_is_the_median_of_repeats_by_how_much_is_attached():
    assert reports.speed(timed(1, [3.0, 9.0, 4.0])) == {"one": 4.0}
    assert reports.speed(timed(10, [11.0, 12.5, 30.0])) == {"ten": 12.5}
    assert reports.speed(run(a=("agent-draft", [(True,)]))) == {}


def test_a_slow_answer_breaks_the_speed_gate():
    assert reports.gates(timed(1, [4.0, 5.0, 6.0]), None) == []
    assert any("one section" in g for g in reports.gates(timed(1, [5.5, 6.0, 4.0]), None))
    assert any("10 sections" in g for g in reports.gates(timed(10, [13.0, 13.0, 1.0]), None))


def test_a_crashed_repeat_is_never_fast():
    report = timed(1, [1.0, 1.0, 1.0])
    report["cases"]["a"]["repeats"][2]["seconds"] = None
    assert any("not timed" in g for g in reports.gates(report, None))


def test_a_case_passes_on_a_majority_of_repeats():
    report = run(
        a=("person", [(True,), (True,), (False,)]), b=("person", [(True,), (False,), (False,)])
    )
    assert [r["passed"] for r in reports.summary(report)] == [True, False]


def test_a_regression_is_seen_case_by_case_even_when_more_cases_pass():
    before = run(a=("person", [(True,)]), b=("person", [(False,)]), c=("person", [(False,)]))
    now = run(a=("person", [(False,)]), b=("person", [(True,)]), c=("person", [(True,)]))
    diff = reports.compare(now, before)
    assert diff["regressed"] == ["a"] and diff["fixed"] == ["b", "c"]
    assert any("passed before, fails now" in g for g in reports.gates(now, before))


def test_one_ungrounded_repeat_breaks_the_gate_even_on_a_draft_case():
    report = run(a=("agent-draft", [(True,), (True,), (True, False)]))
    assert any("ungrounded" in g for g in reports.gates(report, None))


def test_a_failing_draft_case_does_not_gate_and_a_reviewed_one_does():
    assert reports.gates(run(a=("agent-draft", [(False,)])), None) == []
    assert reports.gates(run(a=("person", [(False,)])), None)
    assert reports.gates(run(a=("person", [(True, True, False), (True,), (True,)])), None)


def test_the_saved_baseline_shows_every_new_case_failing():
    baseline = reports.load(reports.HERE / "history" / "baseline-B01-B02.json")
    rows = reports.summary(baseline)
    assert rows and not any(r["passed"] for r in rows)
    assert "Gates hold." in reports.text(baseline)


def test_a_claim_on_a_merged_trace_may_name_the_section_it_counts_for(world):
    from evals.score import ungrounded
    from src.answer.render import feature_name

    s13, d13 = world["codes"]["s13"], world["codes"]["d13"]
    owner = next(c for c in world["features"][d13]["claims"] if c["attribute_key"] == "owner")
    name = feature_name(world["features"][s13])
    answer = {
        "statements": [
            {
                "kind": "fact",
                "text": f"For {name}, the owner is {owner['value_text']}.",
                "refs": [{"type": "claim", "id": owner["id"], "status": "accepted"}],
            }
        ]
    }
    assert ungrounded(answer, world) == []


def _metres(a, b, lat):
    """Distance between two lon/lat points, flat-earth: good to well under a metre here."""
    import math

    kx = 111_320 * math.cos(math.radians(lat))
    return math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110_574)


def _to_line(p, line):
    """From a point to the nearest point of a polyline, in metres, sampled finely."""
    import itertools

    best = float("inf")
    for a, b in itertools.pairwise(line):
        for n in range(1001):
            t = n / 1000
            q = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            best = min(best, _metres(p, q, p[1]))
    return best


def test_the_context_shapes_are_drawn_as_their_cases_need(world):
    def line(code):
        route = next(
            c
            for c in world["features"][world["codes"][code]]["claims"]
            if c["attribute_key"] == "route"
        )
        return route["value_geom"]["coordinates"][0]

    s14, s15, s16, s17, s18 = (line(c) for c in ("s14", "s15", "s16", "s17", "s18"))
    assert _metres(s14[-1], s15[0], 38) < 1  # end to end
    assert _to_line(s16[0], s15) < 1 and _metres(s16[0], s15[0], 38) > 50  # a T
    assert 50 < _to_line(s17[-1], s14) < 1000  # a near miss
    # Crosses s15, but no end of either is near the other: not touching.
    assert all(_to_line(p, s15) > 50 for p in (s18[0], s18[-1]))
    assert all(_to_line(p, s18) > 50 for p in (s15[0], s15[-1]))


def test_a_citation_request_rests_on_the_feature_it_asks_about(world):
    from evals.score import ungrounded

    s14 = world["codes"]["s14"]
    answer = {
        "statements": [
            {
                "kind": "citation_request",
                "text": "I cannot look for new sources yet. This is what I would ask for: "
                f"a source for the owner of section {short_id(s14)}.",
                "refs": [{"type": "feature", "id": s14}],
            }
        ]
    }
    assert ungrounded(answer, world) == []


def test_the_review_table_has_a_row_per_case_with_what_the_world_holds():
    from evals.cases import load
    from evals.review import table

    cases = [c for c in load() if c.behaviour == "B01"]
    rows = table(cases).splitlines()
    assert len(rows) == 2 + len(cases)
    owned = next(r for r in rows if r.startswith("| B01-002"))
    assert "owner Example Pipe Line Co. (accepted, 1932-03, cited to Example Gazette" in owned
    assert "draft" in owned


def test_the_review_table_says_when_an_attached_thing_is_not_in_store():
    from evals.cases import Case
    from evals.review import table

    gone = Case(
        id="B99-001",
        behaviour="B99",
        world="small",
        question={"words": "Tell me", "about": [{"kind": "section", "id": "0" * 32}]},
        must={"fixed_line": "gone"},
        labeled_by="person",
    )
    row = table([gone]).splitlines()[-1]
    assert "(not in store)" in row and "nothing attached" in row and "draft" not in row


def test_a_search_may_name_the_towns_near_its_line_and_no_others():
    from evals.fake_store import load_world
    from evals.score import _towns_near

    world = load_world("small")
    towns = _towns_near(world, {world["codes"]["s01"]})
    assert {"Tribbey", "Wewoka"} <= set(towns)
    assert "Cañon City" not in towns
    assert _towns_near(world, set()) == []
