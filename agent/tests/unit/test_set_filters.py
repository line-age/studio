"""Setting Studio's filters straight from the person's words (plan 2026-12-14-002, U3):
each filter one of the catalogue's for the question's network, checked by code, and
nothing read from store. On the invented world."""

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.schemas import Answer
from src.clients.screen_commands import FILTERS
from src.tools.filters import CATALOGUE_KEY, FilterArg
from tests.support import bound_tools, recording, studio_message


@pytest.fixture(scope="module")
def world():
    return load_world("small")


def set_filters(world, settings, network="gas"):
    store = FakeStore(world)
    tool = next(t for t in bound_tools(store.client(), network=network) if t.name == "set_filters")
    said, artifact = tool.func(settings=[FilterArg.model_validate(s) for s in settings])
    return said, artifact, store


def ask(world, model, words, network="gas"):
    store = FakeStore(world)
    graph = build_graph(store=store.client(), model=model)
    message = studio_message(words, {"words": words, "network": network}, id="q1")
    out = graph.invoke({"messages": [message]})
    return Answer.model_validate(out["answer"]), out, store


def rows(view):
    return [
        (s.words, s.filter, s.value, s.low, s.high, s.fact, s.comparison, s.values)
        for s in view.settings
    ]


def test_named_filters_are_the_whole_answer_with_one_model_call_and_no_store_read(world):
    settings = [
        {"filter": "company", "value": "Sample Gas Co."},
        {"filter": "state", "value": "oklahoma"},
    ]
    model = recording([("set_filters", {"settings": settings})], {"statements": []})

    answer, out, store = ask(
        world, model, "Hi there, can you filter only Sample Gas Co. on the map"
    )

    [statement] = answer.statements
    view = statement.view
    assert (view.told, view.filter, view.select, view.found) == (True, "set", None, False)
    assert view.section_ids == [] and view.network == "gas"
    assert rows(view) == [
        ("in Oklahoma", "state", "Oklahoma", None, None, "state", "is", ["Oklahoma"]),
        (
            "whose owner is Sample Gas Co.",
            "company",
            "Sample Gas Co.",
            None,
            None,
            "owner",
            "is",
            ["Sample Gas Co."],
        ),
    ]
    assert statement.text == (
        "Told Studio to set its filters: in Oklahoma and whose owner is Sample Gas Co."
    )
    assert len(model.sent) == 1 and out["tools"] == ["set_filters"]
    assert store.requests == []


@pytest.mark.parametrize(
    ("setting", "words"),
    [
        ({"filter": "first_shown", "low": 1926, "high": 1926}, "first shown on the 1926 map"),
        ({"filter": "first_shown", "low": 1930}, "first shown on a map of 1930 or later"),
        ({"filter": "line", "value": "none"}, "in no pipeline"),
        ({"filter": "lacking", "value": "owner"}, "with no known owner"),
        ({"filter": "proposal_waiting"}, "with a claim waiting for review"),
        ({"filter": "proposed_end"}, "with an end proposed, not decided yet"),
        ({"filter": "length", "low": 10, "high": 50}, "longer than 10 km as drawn"),
    ],
)
def test_each_filter_of_the_catalogue_goes_as_find_sections_would_send_it(world, setting, words):
    said, artifact, store = set_filters(world, [setting])

    made = artifact["set_filters"]
    assert made["settings"][0]["words"] == words
    assert made["settings"][0]["setting"].filter == CATALOGUE_KEY.get(
        setting["filter"], setting["filter"]
    )
    assert said.startswith("Studio sets its filters: ") and store.requests == []


@pytest.mark.parametrize(
    ("setting", "why"),
    [
        ({"filter": "state", "value": "Atlantis"}, "There is no US state called Atlantis"),
        ({"filter": "size", "value": "wide"}, "Diameter wide: Give a number and a unit"),
        ({"filter": "size", "value": "20 kV"}, "Diameter 20 kV: Give the unit: in or mm."),
        ({"filter": "line", "value": "Sample trunk"}, 'line takes "none"'),
        ({"filter": "lacking", "value": "colour"}, "lacking is one of name, owner"),
        ({"filter": "company", "value": " "}, "company takes an owner's whole name"),
        ({"filter": "length"}, "length needs km"),
        ({"filter": "first_shown"}, "first_shown needs a year"),
    ],
)
def test_a_filter_studio_does_not_have_or_a_bad_value_is_sent_back(world, setting, why):
    said, artifact, store = set_filters(world, [setting])

    assert why in said and artifact == {} and store.requests == []


@pytest.mark.parametrize(
    ("network", "value", "words", "fact", "values"),
    [
        ("gas", "20 inch", "whose diameter is 20 in", "diameter", ("20 in",)),
        ("gas", "20", "whose diameter is 20 in", "diameter", ("20 in",)),
        ("gas", "508 mm", "whose diameter is 508 mm", "diameter", ("508 mm",)),
        ("electric", "132 kilovolts", "whose voltage is 132 kV", "voltage", ("132 kV",)),
    ],
)
def test_the_size_filter_is_the_networks_own_quantity(world, network, value, words, fact, values):
    said, artifact, store = set_filters(world, [{"filter": "size", "value": value}], network)

    [made] = artifact["set_filters"]["settings"]
    assert made["words"] == words
    assert (made["setting"].fact, made["setting"].comparison) == (fact, "is")
    assert made["setting"].values == values
    assert said.startswith("Studio sets its filters: ") and store.requests == []
    assert FILTERS["size"]["networks"] is None


def test_a_refused_filter_goes_back_to_the_model_and_nothing_moves(world):
    bad = [{"filter": "voltage", "value": "230 kV"}]
    model = recording([("set_filters", {"settings": bad})], {"statements": []})

    answer, _, _ = ask(world, model, "only the 230 kV lines")

    assert all(s.view is None for s in answer.statements)
    assert len(model.sent) == 2 and "Input should be 'state'" in model.sent[1]


def test_the_section_list_is_read_once_per_question_however_often_the_model_looks(world):
    # Plan 2026-12-14-002, 4a: each find and count read the whole list again.
    model = recording(
        [("find_sections", {"state": "Oklahoma"})],
        [("find_sections", {"lacking": "owner"})],
        [("find_sections", {"state": "Colorado"})],
        {"statements": []},
    )

    _, _, store = ask(world, model, "which sections are in Oklahoma, Colorado or have no owner?")

    listed = [r for r in store.requests if r.split("?")[0].endswith("/sections")]
    assert len(listed) == 1, store.requests


def test_no_filters_named_clears_them_in_one_call_with_nothing_read(world):
    model = recording([("set_filters", {"settings": []})], {"statements": []})

    answer, _, store = ask(world, model, "I'd like every section back on the screen")

    [statement] = answer.statements
    assert (statement.view.told, statement.view.filter) == (True, "clear")
    assert statement.text == "Told Studio to clear the filters."
    assert len(model.sent) == 1 and store.requests == []
