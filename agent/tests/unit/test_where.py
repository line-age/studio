"""Finding sections by any attribute of the rules file (R38 to R43): the value is what
the section's row holds now, its own or its pipeline's; the value asked for is checked
as the Edit form checks one. On the invented world."""

import json

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.schemas import Answer
from src.clients import value_rules
from src.config import ROOT
from src.tools.network import NO_SUMMARY, WhereArg
from src.worked_out import facts, network
from tests.support import bound_tools, scripted, studio_message

WORKED_OUT = {
    "statements": [
        {
            "kind": "worked_out",
            "text": "",
            "refs": [{"key": "w1", "type": "worked_out", "id": "W1"}],
        }
    ]
}


@pytest.fixture
def world():
    return load_world("small")


def found(world, where, words="select those", **more):
    """What a command finds by these rules: the view change, with sections as codes."""
    store = FakeStore(world)
    # Told to select: the model reads it from the words and says so with `then`.
    model = scripted([("find_sections", {"where": where, "then": "select", **more})], WORKED_OUT)
    graph = build_graph(store=store.client(), model=model)
    out = graph.invoke({"messages": [studio_message(words, {"words": words}, id="q1")]})
    # A gap found (a fact unknown) brings its table after the change.
    statement, *widgets = Answer.model_validate(out["answer"]).statements
    assert all(w.kind == "widget" for w in widgets)
    code = {v: k for k, v in world["codes"].items()}
    view = statement.view
    return (
        view.rule,
        sorted(code[i] for i in view.section_ids),
        [(p.words, sorted(code[i] for i in p.section_ids)) for p in view.parts],
        [(s.filter, s.value) for s in view.settings],
        store,
    )


def where(attribute, comparison, value=None, value_to=None):
    return [
        {"attribute": attribute, "comparison": comparison, "value": value, "value_to": value_to}
    ]


def test_words_are_matched_whatever_their_capitals_and_no_further(world):
    rule, ids, parts, settings, _ = found(world, where("owner", "is", " sample gas co. "))

    assert rule == "whose owner is sample gas co."
    assert ids == ["s20"] and parts == []
    assert settings == [("company", "sample gas co.")]


def test_a_section_with_no_owner_of_its_own_reads_its_pipelines(world):
    _, ids, _, _, store = found(world, where("owner", "is", "Example Pipe Line Co."))

    assert ids == ["d19", "s02", "s06", "s07", "s16"]
    line = world["codes"]["l01"]
    own = {
        code
        for code, fid in world["codes"].items()
        if any(
            c["attribute_key"] == "owner"
            and c["status"] == "accepted"
            and c["value_text"] == "Example Pipe Line Co."
            for c in world["features"][fid]["claims"]
        )
    }
    # Some are found only through the pipeline, which was read for it.
    assert set(ids) - own and any(line in r for r in store.requests)


@pytest.mark.parametrize(
    ("rules", "rule", "ids"),
    [
        (where("owner", "contains", "GAS"), 'whose owner contains "GAS"', ["s10", "s15", "s20"]),
        (
            where("owner", "is_not", "Sample Gas Co."),
            "whose owner is not Sample Gas Co.",
            ["d19", "s02", "s06", "s07", "s10", "s13", "s15", "s16"],
        ),
        (
            where("owner", "known"),
            "with a known owner",
            ["d19", "s02", "s06", "s07", "s10", "s13", "s15", "s16", "s20"],
        ),
        (where("owner", "proposal_waiting"), "with an owner proposed and not decided", ["s03"]),
        (where("operator", "disagree"), "whose sources disagree about its operator", ["s05"]),
        (where("owner", "disagree"), "whose sources disagree about its owner", []),
        (where("name", "known"), "with a known name", ["s06", "s07", "s11", "s16"]),
        (where("diameter", "is", "20 in"), "whose diameter is 20 in", ["s02"]),
        (where("diameter", "at_least", "18 in"), "with a diameter of at least 18 in", ["s02"]),
        # s07's sources disagree (16 in, then 20 in): it is compared by the 16 in it shows.
        (where("diameter", "at_most", "20 in"), "with a diameter of at most 20 in", ["s02", "s07"]),
        (
            where("diameter", "between", "10 in", "20 in"),
            "with a diameter of 10 to 20 in",
            ["s02", "s07"],
        ),
        (
            where("diameter", "at_least", "100 mm"),
            "with a diameter of at least 100 mm",
            ["s02", "s07"],
        ),
    ],
)
def test_each_comparison_finds_what_the_rows_hold_now(world, rules, rule, ids):
    said, got, _, _, _ = found(world, rules)

    assert (said, got) == (rule, ids)


@pytest.mark.parametrize(
    "rules",
    [
        where("diameter", "at_least", "13 in"),
        where("diameter", "at_most", "16 in"),
        where("diameter", "between", "10 in", "30 in"),
        where("diameter", "is", "16 in"),
    ],
)
def test_a_size_whose_sources_disagree_is_compared_by_the_one_its_row_shows(world, rules):
    # s07 holds 16 in (written last) and 20 in: a section has one size for life, so
    # they disagree, and Studio's filter (`numberOf`) compares the 16 in its row shows.
    _, ids, _, _, _ = found(world, rules)

    assert "s07" in ids


def test_unknown_counts_the_pipelines_value_and_is_every_section_not_known(world):
    _, unknown, _, settings, _ = found(world, where("owner", "unknown"))
    _, known, _, _, _ = found(world, where("owner", "known"))

    assert settings == [("lacking", "owner")]
    assert not set(unknown) & set(known)
    assert len(unknown) + len(known) == 20


def test_a_status_only_a_map_supports_is_not_that_status(world):
    # Most sections are "operational" only by a map that shows the line: drawn, no more.
    _, ids, _, _, _ = found(world, where("status", "is", "Operational"))

    assert ids == ["s11"]


def test_nothing_is_x_but_values_contain_it_each_spelling_is_offered(world):
    rule, ids, parts, _, _ = found(world, where("owner", "is", "gas"))

    assert (rule, ids) == ("whose owner is gas", [])
    assert parts == [
        ("whose owner is Invented Natural Gas Corp.", ["s10", "s15", "s20"]),
        ("whose owner is Sample Gas Co.", ["s20"]),
    ]


def test_spellings_are_counted_under_the_other_rules(world):
    _, ids, parts, _, _ = found(world, where("owner", "is", "gas"), state="Oklahoma")

    assert ids == []
    assert parts[-1] == ("whose owner is Invented Natural Gas Corp.", ["s10"])
    assert parts[0][0] == "in Oklahoma" and parts[1] == ("whose owner is gas", [])


def test_a_rule_on_a_value_joins_the_other_rules(world):
    rule, ids, _, _, _ = found(world, where("owner", "known"), state="Oklahoma")

    assert rule == "in Oklahoma and with a known owner"
    assert ids == ["s02", "s10"]


@pytest.mark.parametrize(
    ("args", "line"),
    [
        (
            ("colour", "is", "red", None),
            "colour is not something sections are found by. It is one of: name, owner, operator,",
        ),
        (("route", "known", None, None), "route is not something sections are found by."),
        (("commodity", "is", "gas", None), "commodity is not something sections"),
        (("voltage", "is", "20 kV", None), "voltage is not something sections"),
        (
            ("status", "is", "broken", None),
            "status is one of: proposed, permitted, under_construction, operational, maintenance,",
        ),
        (("status", "contains", "oper", None), "status is compared by one of: is, is_not,"),
        (("diameter", "contains", "20", None), "diameter is compared by one of: is, at_least"),
        (("owner", "at_least", "5", None), "owner is compared by one of: is, is_not, contains"),
        (("owner", "is", "  ", None), "Give the value owner is compared with."),
        (("diameter", "between", "10 in", None), "Give both ends of the span."),
        (("diameter", "between", "16 in", "10 in"), "Give both ends in the same unit"),
        (("diameter", "between", "10 in", "400 mm"), "Give both ends in the same unit"),
    ],
)
def test_a_rule_the_rules_file_refuses_finds_nothing_and_says_what_is_allowed(args, line):
    attribute, comparison, value, value_to = args
    said = network.where_named(attribute, comparison, value, value_to, "gas")

    assert isinstance(said, str) and said.startswith(line)


def test_a_quantity_with_no_unit_is_refused_in_the_edit_forms_words():
    said = network.where_named("diameter", "is", "20", None, "gas")

    with pytest.raises(value_rules.RuleError) as error:
        value_rules.read_typed("diameter", "20")
    assert said == str(error.value)


def test_the_attributes_follow_the_network_and_the_rules_file(monkeypatch):
    assert network.attributes_for("electric") == ["name", "owner", "operator", "status", "voltage"]
    # A fact added to the rules file is found by with no other change (R38).
    added = {
        "key": "coating",
        "value_type": "text",
        "cardinality": "one",
        "feature_kinds": ["section"],
        "networks": None,
        "enum_values": None,
        "units": None,
        "min_value": None,
    }
    monkeypatch.setitem(value_rules.RULES, "coating", added)

    assert "coating" in network.attributes_for("gas")
    rule = network.where_named("Coating", "contains", "tar", None, "gas")
    assert isinstance(rule, network.Where) and rule.words == 'whose coating contains "tar"'


def test_a_refused_rule_reads_nothing_from_store(world):
    store = FakeStore(world)
    model = scripted([("find_sections", {"where": where("colour", "is", "red")})], WORKED_OUT)
    graph = build_graph(store=store.client(), model=model)

    graph.invoke({"messages": [studio_message("q", {"words": "which are red?"}, id="q1")]})

    assert not any("/sections" in r for r in store.requests)


def test_a_store_that_lists_no_values_is_said_as_that_and_nothing_is_found(world):
    store = FakeStore(world | {"no_summary": True})
    [find] = [t for t in bound_tools(store.client()) if t.name == "find_sections"]

    said, artifact = find.func(where=[WhereArg(attribute="owner", comparison="known")])

    assert said == NO_SUMMARY and artifact == {}


def test_the_summary_is_asked_for_only_when_a_rule_needs_it(world):
    store = FakeStore(world)
    model = scripted([("find_sections", {"state": "Oklahoma"})], WORKED_OUT)
    graph = build_graph(store=store.client(), model=model)
    graph.invoke({"messages": [studio_message("q", {"words": "select those"}, id="q1")]})
    assert not any("include=summary" in r for r in store.requests)

    *_, store = found(world, where("diameter", "known"))
    assert any("include=summary" in r for r in store.requests)
    # A fact a section never reads from its pipeline: no pipeline is read for it.
    assert not any("/features/" in r for r in store.requests)


# What holds now: the same cases Studio is tested on -------------------------------------

CASES = json.loads((ROOT / "contract" / "fact-cases.json").read_text())["cases"]


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_what_a_row_holds_now_is_read_as_studio_reads_it(case):
    claims = [
        facts.Stated(c["value"], c["valid"], num=c.get("num"), unit=c.get("unit"))
        for c in case["claims"]
    ]

    assert [s.value for s in facts.holding(case["key"], claims)] == case["holds"]
    assert facts.disagree(case["key"], claims) is case["disagree"]


def test_a_claim_with_no_value_in_words_is_not_read():
    assert facts.stated("owner", {"value_text": None, "value_num": None}) is None
    assert facts.stated("diameter", {"value_num": 12.0, "value_unit": "in"}).value == "12 in"
    assert facts.stated("gauge", {"value_num": 4.5, "value_unit": None}).value == "4.5"
