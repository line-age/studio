"""Temporary: freezes what the chat does around a search before the search engine moves
into this service (a pure refactoring). Through the graph, as Studio drives it. Delete
once the move is merged; the tests that say what a search must do are in `test_cite.py`.
"""

import pytest

from evals.world import FakeCite, _FakeRun, load_world
from src.answer.render import FIXED_LINES
from src.flows.cite_flow import CITE_LINES
from tests.unit.test_cite import Chat, offered, request


@pytest.fixture
def world():
    return load_world("small")


def texts(out, kind=None) -> list[str]:
    return [s["text"] for s in out["answer"]["statements"] if kind is None or s["kind"] == kind]


def offer_of(chat, world):
    s01 = world["codes"]["s01"]
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01], press=False)
    return offered(out)["search"]["id"]


def press(chat, offer):
    return chat.ask("Search", action={"kind": "search", "offer": offer}, press=False)


class Forgetful(FakeCite):
    """A service that restarted: it no longer knows the search it started."""

    def get(self, run_id):
        return None


class Nonsense(FakeCite):
    """A search that ends with something that is not a result."""

    def start(self, section):
        run = super().start(section)
        run._outcome = {"schema_version": "0.4", "claims": "none"}
        return run


class StoreGoesAway(FakeCite):
    """Store stops answering once the search has started."""

    def __init__(self, store_of, *scripts):
        super().__init__(*scripts)
        self.store_of = store_of

    def start(self, section):
        run = super().start(section)
        self.store_of().fail = "unreachable"
        return run


def test_a_search_the_service_no_longer_knows_says_it_was_lost(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=Forgetful())
    out = press(chat, offer_of(chat, world))
    assert texts(out, "searched") == [CITE_LINES["lost"]]
    assert out["cite_job"] is None
    assert out["cite"]["runs"][-1]["outcome"] == "nothing came back"


def test_a_search_that_could_not_be_reached_says_it_could_not_finish(world):
    cite = FakeCite(unreachable=True)
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=cite)
    out = press(chat, offer_of(chat, world))
    assert texts(out, "searched") == [CITE_LINES["failed"]]
    assert out["cite"]["runs"][-1]["outcome"] == "nothing came back"
    assert out["cite"]["findings"] == {}


def test_a_result_that_cannot_be_read_says_the_search_could_not_finish(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=Nonsense())
    out = press(chat, offer_of(chat, world))
    assert texts(out, "searched") == [CITE_LINES["failed"]]
    assert out["cite"]["findings"] == {}


def test_with_no_search_service_the_press_says_search_is_off(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]))
    offer = offer_of(chat, world)
    # As a service started with no search configured.
    for node in chat.graph.nodes.values():
        deps = getattr(getattr(node.bound, "func", None), "args", [None])[0]
        if deps is not None and hasattr(deps, "cite"):
            deps.cite = None
    out = press(chat, offer)
    assert texts(out) == [CITE_LINES["search_off"]]
    assert chat.cite.inputs == []


def test_store_unreachable_at_the_press_is_said_and_the_search_can_be_pressed_again(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]))
    offer = offer_of(chat, world)
    chat.store.fail = "unreachable"
    out = press(chat, offer)
    assert texts(out) == [FIXED_LINES["store_unreachable"]]
    assert chat.cite.inputs == [] and out["cite_job"] is None
    chat.store.fail = None
    again = press(chat, offer)
    assert "finding" in [s["kind"] for s in again["answer"]["statements"]]


def test_a_finding_is_still_shown_when_store_cannot_be_read_after_the_search(world):
    box = {}
    cite = StoreGoesAway(lambda: box["chat"].store, "owner_found")
    chat = box["chat"] = Chat(
        world, request(world["codes"]["s01"], places=["Sampleton"]), cite=cite
    )
    out = press(chat, offer_of(chat, world))
    [finding] = [s for s in out["answer"]["statements"] if s["kind"] == "finding"]
    assert finding["finding"]["in_store"] is None
    assert out["cite"]["runs"][-1]["outcome"] == "found F1"


def test_the_steps_of_a_search_are_the_services_lines_in_order_and_end_closed(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]))
    out = press(chat, offer_of(chat, world))
    cited = [s for s in out["steps"] if s.get("by") == "cite"]
    assert [s["text"] for s in cited] == [
        "Searching our sources",
        "Our corpus of the journals: not available yet",
        "Searching the web, our sources only",
        "searching the web: Sampleton Exampleville pipe line 1931 (4 results)",
        "reading The Example Trade Journal 1931-03-12: Vol 12 Iss 3",
    ]
    assert all(s["done"] for s in out["steps"])


def test_each_pass_of_the_wait_touches_the_search(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]))
    press(chat, offer_of(chat, world))
    [run] = chat.cite.runs.values()
    assert isinstance(run, _FakeRun) and run.touches >= 3


def test_what_reaches_the_service_is_the_section_as_the_offer_kept_it(world):
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]))
    out = chat.ask("Find who owned it; it runs through Sampleton.", [world["codes"]["s01"]])
    [sent] = chat.cite.inputs
    assert sent["section_id"] == world["codes"]["s01"]
    assert sent["places_given"] == ["Sampleton"]
    assert sent["attributes"] == ["Ownership"]
    window = sent["search_window"]
    assert out["offer"]["search"]["years"] == [window["from"], window["to"]]
