"""One network for everything (plan 2026-12-06-003, phase 1): no read made for a question
returns another network's section. The invented world gets an oil twin of every section
and pipeline, drawn on the same lines with ids of its own; asked in natural gas, every
read across the network must come out as it does with no twins at all."""

import json
import re
import uuid

import pytest
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver

from evals.world import FakeCite, FakeStore, load_world
from src.agent.graph import build_graph
from src.answer.render import FIXED_LINES
from src.flows.cite_flow import CITE_LINES
from src.worked_out import context, places
from tests.support import bound_tools, recording, scripted, studio_message
from tests.unit.test_cite import Chat, offered, request
from tests.unit.test_graph import unknown_owner

_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")


def oil_twin(section_id: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"oil-twin:{section_id}"))


def with_oil_twins(world: dict) -> tuple[dict, set[str]]:
    """The world with an oil twin of each section, pipeline and link; and the twins' ids."""
    plain = json.dumps({k: world[k] for k in ("sections", "features", "links")})
    twins: set[str] = set()

    def twin(match: re.Match) -> str:
        new = oil_twin(match.group(0))
        twins.add(new)
        return new

    oil = json.loads(_UUID.sub(twin, plain).replace('"network": "gas"', '"network": "oil"'))
    out = json.loads(json.dumps(world))
    out["sections"] += oil["sections"]
    out["features"] |= oil["features"]
    out["links"] += oil["links"]
    return out, twins


@pytest.fixture(scope="module", params=["small", "wide"])
def worlds(request):
    plain = load_world(request.param)
    twinned, twins = with_oil_twins(plain)
    return plain, twinned, twins


def _find(world, tool_index, **rules):
    tool = bound_tools(FakeStore(world).client(), network="gas")[tool_index]
    return tool.func(**rules)


def test_the_twins_are_there_to_be_found(worlds):
    # Without this, every test below would pass on a world with no other network.
    _, twinned, twins = worlds
    rows = FakeStore(twinned).client().sections(network="oil").rows
    assert rows and {r["properties"]["section_id"] for r in rows} <= twins


@pytest.mark.parametrize(
    "rules", [{}, {"lacking": "owner"}, {"in_line": False}, {"near": "Moffat, Colorado"}]
)
def test_sections_across_the_network_are_the_gas_ones_only(worlds, rules):
    plain, twinned, _ = worlds
    assert _find(twinned, 5, **rules) == _find(plain, 5, **rules)


@pytest.mark.parametrize("rules", [{}, {"lacking": "owner"}, {"proposed_only": True}])
def test_pipelines_across_the_network_are_the_gas_ones_only(worlds, rules):
    plain, twinned, _ = worlds
    assert _find(twinned, 6, **rules) == _find(plain, 6, **rules)


def test_what_touches_a_section_and_what_is_near_it_are_in_its_network(worlds):
    plain, twinned, twins = worlds
    before, after = FakeStore(plain).client(), FakeStore(twinned).client()
    for row in plain["sections"]:
        sid = row["properties"]["section_id"]
        feature = after.feature(sid)
        touching = context.find_neighbours(after, feature)
        near = context.find_nearby(after, feature)
        assert not {i for i, *_ in touching.found} & twins
        assert not {i for i, _ in near.found} & twins
        assert touching.found == context.find_neighbours(before, before.feature(sid)).found
        assert near.found == context.find_nearby(before, before.feature(sid)).found


# cite searches a network only as its entry says (src/flows/cite_networks.py).


def drawn_in(world: dict, network: str) -> str:
    """s01, moved into `network`: its feature and its rows."""
    s01 = world["codes"]["s01"]
    world["features"][s01]["network"] = network
    for row in world["sections"]:
        if row["properties"]["section_id"] == s01:
            row["properties"]["network"] = network
    return s01


def test_a_section_in_a_network_cite_does_not_search_gets_a_line_and_no_search():
    world = load_world("small")
    s01 = drawn_in(world, "electric")
    chat = Chat(world, request(s01, places=["Sampleton"]), network="electric")
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    assert offered(out) is None
    assert [s["text"] for s in out["answer"]["statements"]] == [CITE_LINES["network_not_searched"]]
    assert chat.cite.inputs == []


@pytest.mark.parametrize(("network", "carries"), [("gas", "natural gas"), ("oil", "crude oil")])
def test_a_section_in_a_network_cite_searches_is_searched_as_its_network(network, carries):
    world = load_world("small")
    s01 = drawn_in(world, network)
    chat = Chat(world, request(s01, places=["Sampleton"]), network=network)
    chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    assert [i["line_type"] for i in chat.cite.inputs] == [carries]


@pytest.mark.parametrize(("network", "carries"), [("gas", "natural gas"), ("oil", "crude oil")])
def test_the_search_card_says_what_cite_is_told_the_line_carries(network, carries):
    # Figma section 34, board B: the card's Network row reads what cite is sent.
    world = load_world("small")
    s01 = drawn_in(world, network)
    chat = Chat(world, request(s01, places=["Sampleton"]), network=network)
    out = chat.ask("Find who owned it; it runs through Sampleton.", [s01])
    assert out["offer"]["search"]["line_type"] == carries
    assert [i["line_type"] for i in chat.cite.inputs] == [carries]


@pytest.mark.parametrize(
    "design",
    [
        {"show_as": ["bars"], "group_by": "owner"},
        {"show_as": ["bars"], "group_by": "edition"},
        {"show_as": ["donut"], "group_by": "known:diameter", "measure": "km"},
    ],
)
def test_drawings_of_the_network_are_of_the_gas_ones_only(worlds, design):
    plain, twinned, _ = worlds

    def drawn(world):
        tools = {t.name: t for t in bound_tools(FakeStore(world).client(), network="gas")}
        return tools["show"].func(set_handle="network", **design)

    assert drawn(twinned) == drawn(plain)


def follow_up(world, *asked, cite=None, steps=(), fail_last=None, model=None):
    """A thread of (words, attached, network), as Studio holds it; the last turn and the
    ids store was asked for in it."""
    store = FakeStore(world)
    model = model or scripted(*steps)
    graph = build_graph(store=store.client(), model=model, cite=cite, writer=None, cite_poll=0)
    graph.checkpointer = InMemorySaver()
    config: RunnableConfig = {"configurable": {"thread_id": "t"}, "recursion_limit": 200}
    out: dict = {}
    for n, (words, about, network) in enumerate(asked, 1):
        store.requests.clear()
        store.fail = fail_last if n == len(asked) else None
        question = {
            "words": words,
            "about": [{"kind": "section", "id": i} for i in about],
            "network": network,
        }
        out = graph.invoke({"messages": [studio_message(words, question, id=f"q{n}")]}, config)
    return out, [r.removeprefix("/features/") for r in store.requests if "/features/" in r]


GREETING = {"statements": [{"kind": "greeting", "text": "", "refs": []}]}


def test_a_follow_up_after_changing_network_does_not_carry_the_other_networks_things():
    world, _ = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    _, read = follow_up(
        world, ("Hello", [s01], "gas"), ("And who owns it?", [], "oil"), steps=[GREETING] * 2
    )
    assert read == []


def test_back_on_a_network_a_follow_up_is_about_the_last_things_asked_on_it():
    world, twins = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    out, read = follow_up(
        world,
        ("Hello", [s01], "gas"),
        ("Hello", [oil_twin(s01)], "oil"),
        ("And who owns it?", [], "gas"),
        steps=[GREETING, GREETING, unknown_owner(s01)],
    )
    assert s01 in read and not set(read) & twins
    assert [r["id"] for r in out["answer"]["carried"]] == [s01]


WAITS_FOR_TOWNS = "Find who owned it."


def no_towns(monkeypatch):
    """No town near anything, so a search asked for waits for the person to name some."""
    monkeypatch.setattr(places, "all_places", lambda: ())


def test_a_message_with_nothing_attached_steers_the_search_on_its_own_network(monkeypatch):
    no_towns(monkeypatch)
    world, _ = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    out, read = follow_up(
        world,
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("What about it?", [], "gas"),
        cite=FakeCite(),
        steps=[request(s01), unknown_owner(s01)],
    )
    assert out["cite"]["pending"]["section_id"] == s01
    assert s01 in read and out["answer"]["carried"] == []


def test_a_follow_up_is_about_the_last_things_asked_not_an_older_search(monkeypatch):
    no_towns(monkeypatch)
    world = load_world("small")
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]
    out, read = follow_up(
        world,
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("What is near by this line", [s02], "gas"),
        ("I mean a place or a town", [], "gas"),
        cite=FakeCite(),
        steps=[request(s01), GREETING, GREETING],
    )
    assert s02 in read and s01 not in read
    assert out["cite"]["pending"]["section_id"] == s01


def test_a_follow_up_after_an_unattached_question_is_still_about_the_waiting_search(monkeypatch):
    no_towns(monkeypatch)
    world = load_world("small")
    s01, s02 = world["codes"]["s01"], world["codes"]["s02"]
    out, read = follow_up(
        world,
        ("Hello", [s02], "gas"),
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("Hello again", [], "gas"),
        ("What about it?", [], "gas"),
        cite=FakeCite(),
        steps=[GREETING, request(s01), GREETING, unknown_owner(s01)],
    )
    assert s01 in read and s02 not in read
    assert out["answer"]["carried"] == []


def test_a_search_on_another_network_is_not_steered_and_the_last_things_here_are_carried(
    monkeypatch,
):
    no_towns(monkeypatch)
    world, _ = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    here = oil_twin(s01)
    out, _ = follow_up(
        world,
        ("Hello", [here], "oil"),
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("And who owns it?", [], "oil"),
        cite=FakeCite(),
        steps=[GREETING, request(s01), unknown_owner(here)],
    )
    assert out["cite"]["pending"]["section_id"] == s01
    assert [r["id"] for r in out["answer"]["carried"]] == [here]


def test_with_nothing_asked_on_this_network_the_other_ones_search_is_not_read_for_the_model(
    monkeypatch,
):
    no_towns(monkeypatch)
    world, _ = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    model = recording(request(s01), GREETING)
    out, _ = follow_up(
        world,
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("Hello again", [], "oil"),
        cite=FakeCite(),
        model=model,
    )
    assert out["cite"]["pending"]["section_id"] == s01
    assert out["tools"] == []
    assert s01 not in model.sent[-1]


def found_in_gas(world, *then):
    """A gas search that found F1, then a turn on each network named; the last answer and
    the last prompt."""
    s01 = world["codes"]["s01"]
    draft = {"kind": "finding", "text": "", "refs": [{"key": "f", "type": "finding", "id": "F1"}]}
    model = recording(request(s01, places=["Sampleton"]), *[{"statements": [draft]}] * 4)
    graph = build_graph(
        store=FakeStore(world).client(), model=model, cite=FakeCite(), writer=None, cite_poll=0
    )
    graph.checkpointer = InMemorySaver()
    config: RunnableConfig = {"configurable": {"thread_id": "t"}, "recursion_limit": 200}

    def say(n, words, network, **more):
        about = [{"kind": "section", "id": s01}] if n == 1 else []
        question = {"words": words, "about": about, "network": network, **more}
        return graph.invoke({"messages": [studio_message(words, question, id=f"q{n}")]}, config)

    card = offered(say(1, "Find who owned it; it runs through Sampleton.", "gas"))
    assert card is not None
    out = say(2, "Search", "gas", action={"kind": "search", "offer": card["search"]["id"]})
    assert "F1" in out["cite"]["findings"]
    for n, network in enumerate(then, 3):
        out = say(n, "What did you find?", network)
    return out, model.sent[-1]


def test_what_a_search_found_on_another_network_is_neither_told_nor_answered():
    world, _ = with_oil_twins(load_world("small"))
    out, prompt = found_in_gas(world, "oil")
    assert "F1:" not in prompt and world["codes"]["s01"] not in prompt
    assert [s["kind"] for s in out["answer"]["statements"]] == ["failure"]
    assert "F1" in out["cite"]["findings"]


def test_back_on_its_network_what_a_search_found_is_told_again():
    world, _ = with_oil_twins(load_world("small"))
    out, prompt = found_in_gas(world, "oil", "gas")
    assert "F1:" in prompt
    assert [s["kind"] for s in out["answer"]["statements"]] == ["finding"]


def test_a_follow_up_does_not_wait_on_the_other_networks_section(monkeypatch):
    no_towns(monkeypatch)
    world, _ = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    here = oil_twin(s01)
    _, read = follow_up(
        world,
        ("Hello", [here], "oil"),
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("And who owns it?", [], "oil"),
        cite=FakeCite(),
        steps=[GREETING, request(s01), unknown_owner(here)],
    )
    assert s01 not in read


def test_a_searched_section_store_cannot_read_is_said(monkeypatch):
    no_towns(monkeypatch)
    world, _ = with_oil_twins(load_world("small"))
    s01 = world["codes"]["s01"]
    out, _ = follow_up(
        world,
        (WAITS_FOR_TOWNS, [s01], "gas"),
        ("What about it?", [], "gas"),
        cite=FakeCite(),
        steps=[request(s01)],
        fail_last="unreachable",
    )
    assert [s["text"] for s in out["answer"]["statements"]] == [FIXED_LINES["store_unreachable"]]
