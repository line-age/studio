"""A search reads our journals only: when it is offered, the years it covers, and what the
search card is told. On the invented world, the invented journals and a scripted model."""

import pytest
from langgraph.checkpoint.memory import InMemorySaver

from evals.world import FakeCite, load_world
from src.agent.deps import make_deps
from src.agent.graph import build_graph
from src.answer.finding import reference
from src.answer.schemas import Finding, Ref
from src.flows import cite_flow
from src.flows.cite_flow import CITE_LINES
from src.flows.cite_input import default_window
from src.flows.cite_result import CiteJournalQuery, CiteResult
from src.worked_out.context import Editions
from tests.support import scripted, studio_message
from tests.unit.test_cite import Chat, offered, request
from tests.unit.test_next_steps import unknown
from tests.unit.test_read_store import answer

SECTION = Ref(type="feature", id="s", label="section x")


@pytest.fixture
def world():
    return load_world("small")


class NotConnected(Chat):
    """A chat on a service whose settings name no address for our journals."""

    def __init__(self, world, *steps, before: Chat | None = None) -> None:
        super().__init__(world, *steps)
        with pytest.MonkeyPatch.context() as settings:
            settings.setenv("SEARCH", "on")
            settings.setenv("CITE_CORPUS_URL", " ")
            self.graph = build_graph(
                store=self.store.client(), model=scripted(*steps), writer=self.writer
            )
        self.graph.checkpointer = before.graph.checkpointer if before else InMemorySaver()
        self.n = before.n if before else 0


def lines(out) -> list[str]:
    return [s["text"] for s in out["answer"]["statements"]]


# When a search can be started


@pytest.mark.parametrize(
    ("search", "address", "can", "why"),
    [
        ("on", "http://journals.test", True, None),
        ("on", "", False, "not_connected"),
        ("off", "http://journals.test", False, "search_off"),
        ("off", "", False, "search_off"),
    ],
)
def test_a_search_needs_the_switch_and_an_address(monkeypatch, search, address, can, why):
    monkeypatch.setenv("SEARCH", search)
    monkeypatch.setenv("CITE_CORPUS_URL", address)
    deps = make_deps(model=scripted())
    assert (deps.cite is not None) == can
    assert can or deps.no_search == why


def test_asked_to_search_with_no_journals_it_says_so_and_shows_no_card(world):
    s01 = world["codes"]["s01"]
    two = request(s01, places=["Sampleton"])
    two["statements"] += request(s01, "diameter")["statements"]
    out = NotConnected(world, two).ask("Find its owner and diameter.", [s01], press=False)
    assert lines(out) == [CITE_LINES["not_connected"]]
    assert out["answer"]["statements"][0]["request"] is None


def test_search_pressed_on_a_card_from_before_is_refused_and_runs_nothing(world):
    s01 = world["codes"]["s01"]
    before = Chat(world, request(s01, places=["Sampleton"]))
    offer = offered(before.ask("Find the owner, through Sampleton.", [s01], press=False))
    action = {"kind": "search", "offer": offer["search"]["id"]}
    out = NotConnected(world, before=before).ask("Search", action=action, press=False)
    assert lines(out) == [CITE_LINES["not_connected"]] and out["cite_job"] is None


def test_search_pressed_in_details_is_answered_with_the_line_not_a_card(world):
    action = {"kind": "way", "section_id": world["codes"]["s01"], "attribute": "owner"}
    out = NotConnected(world).ask("Search", action=action, press=False)
    assert lines(out) == [CITE_LINES["not_connected"]]


def test_an_unknown_owner_is_offered_to_be_set_by_hand_and_no_search(world):
    s01 = world["codes"]["s01"]
    out = NotConnected(world, unknown(s01, "owner")).ask("Who owned it?", [s01], press=False)
    [way] = out["answer"]["statements"][0]["way"]
    assert (way["kind"], way["label"]) == ("set", "Set the owner")


def test_a_sections_card_has_no_search(world):
    s01 = world["codes"]["s01"]
    chat = NotConnected(world, answer(s01, card=True))
    out = chat.ask("What do we know about this section?", [s01], press=False)
    widget = out["answer"]["statements"][1]["widget"]
    assert [a["label"] for a in widget["actions"]] == ["Show on map"]


# The years


@pytest.mark.parametrize(
    ("years", "complete", "window"),
    [
        ([1937, 1947, 1950], True, (1937, 1947)),
        ([1929, 1937, 1947], True, (1937, 1947)),
        ([1947, 1950], True, None),
        ([1937, 1947], False, None),
    ],
    ids=["the whole gap", "the last map without it", "on the first map", "maps not all read"],
)
def test_the_years_run_from_the_last_map_without_it_to_the_first_with_it(years, complete, window):
    assert default_window(1947, Editions(years, complete=complete)) == window


def test_a_line_on_the_first_map_sends_no_years(world):
    s08 = world["codes"]["s08"]
    chat = Chat(world, request(s08, "diameter", places=["Sampleton"]))
    out = chat.ask("Find the diameter, through Sampleton.", [s08])
    [sent] = chat.cite.inputs
    assert "search_window" not in sent
    assert out["offer"]["search"]["years"] == []


# What the card is told


def lead(n: int, *texts: str, page: str | None = None, opened: bool = False) -> dict:
    return {
        "title": f"Example Gas Journal {n}",
        "printed_page": page,
        "url": f"https://example.org/details/{n}/page/n1",
        "snippets": [{"text": t, "spans": [[0, 3]]} for t in texts],
        "opened": opened,
    }


def searched(passages: int, *leads: dict) -> CiteResult:
    step = {
        "step": "corpus",
        "ran": True,
        "years": [1929, 1931],
        "passages": passages,
        "page_leads": list(leads),
    }
    return CiteResult.model_validate({"schema_version": "0.4", "status": "ok", "searched": [step]})


def test_the_counts_and_every_page_listed_reach_the_card_in_order():
    leads = [lead(n, "Its best words", "More", page=str(n), opened=n < 5) for n in range(10)]
    [step] = cite_flow.search_steps(searched(463, *leads), SECTION, ["owner"], found=True)
    assert step.text == "Searched our journals: 463 passages, 10 pages listed, 5 opened."
    journals = step.journals
    assert (journals.passages, journals.listed, journals.opened) == (463, 10, 5)
    assert [p.page for p in journals.pages] == [str(n) for n in range(10)]
    assert [s.text for s in journals.pages[0].snippets] == ["Its best words", "More"]
    assert journals.pages[0].snippets[0].spans == [(0, 3)]


@pytest.mark.parametrize(
    ("result", "line"),
    [
        (searched(0), "No page in our journals mentions its name or towns for 1929 to 1931."),
        (
            searched(4, *[lead(n, "Its name", opened=n == 0) for n in range(4)]),
            (
                "4 pages listed from our journals mention its name or towns for 1929 to 1931. "
                "1 of them was opened, and it did not give the owner or the diameter."
            ),
        ),
        (
            searched(4, *[lead(n, "Its name", opened=n < 3) for n in range(4)]),
            (
                "4 pages listed from our journals mention its name or towns for 1929 to 1931. "
                "3 of them were opened, and none gave the owner or the diameter."
            ),
        ),
        (
            searched(4, *[lead(n, "Its name", opened=True) for n in range(4)]),
            (
                "4 pages listed from our journals mention its name or towns for 1929 to 1931, "
                "but none gave the owner or the diameter."
            ),
        ),
        (
            searched(1, lead(1, "Its name", opened=True)),
            (
                "1 page listed from our journals mentions its name or towns for 1929 to 1931, "
                "but it did not give the owner or the diameter."
            ),
        ),
        (
            searched(4, *[lead(n, "Its name") for n in range(4)]),
            (
                "4 pages listed from our journals mention its name or towns for 1929 to 1931, "
                "but none was opened, so the owner or the diameter was not looked for on them."
            ),
        ),
    ],
    ids=["no page", "one of four opened", "some opened", "all opened", "one page", "none opened"],
)
def test_nothing_found_says_why(result, line):
    [step] = cite_flow.search_steps(result, SECTION, ["owner", "diameter"], found=False)
    assert step.text == line and step.journals.listed == len(step.journals.pages)


def asked(by, step, years, passages):
    return {
        "by": by,
        "step": step,
        "together": [["Sampleton"]],
        "years": years,
        "passages": passages,
        "pages": passages,
    }


@pytest.mark.parametrize(
    ("queries", "said"),
    [
        (
            [asked("code", "two_towns", (1929, 1931), 2)],
            "mentions its name or towns for 1929 to 1931",
        ),
        (
            [
                asked("code", "two_towns", (1929, 1931), 0),
                asked("code", "wider_years", (1924, 1936), 1),
            ],
            "mentions its name or towns for 1924 to 1936",
        ),
        (
            [
                asked("code", "two_towns", (1929, 1931), 1),
                asked("model", None, (1929, 1936), 1),
            ],
            "mentions what the Agent asked about for 1929 to 1936",
        ),
    ],
)
def test_pages_are_said_for_the_years_and_words_that_found_them(queries, said):
    result = searched(1, lead(1, "Its words", opened=True))
    step = result.searched[0].model_copy(
        update={"asked": [CiteJournalQuery.model_validate(q) for q in queries]}
    )
    result = result.model_copy(update={"searched": [step]})
    [line] = cite_flow.search_steps(result, SECTION, ["owner"], found=False)
    assert said in line.text


def test_years_the_journals_do_not_cover_are_not_said_to_be_unsearched():
    result = searched(0)
    step = result.searched[0].model_copy(update={"empty": "years"})
    result = result.model_copy(update={"searched": [step]})
    [line] = cite_flow.search_steps(result, SECTION, ["owner"], found=False)
    assert line.text == "Our journals hold nothing about a line for 1929 to 1931."


def test_what_matched_shows_while_it_runs_and_gives_way_to_the_report(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, request(s01, places=["Sampleton"]))
    offer = offered(chat.ask("Find the owner, through Sampleton.", [s01], press=False))
    question = {"words": "Search", "about": [], "network": "gas"}
    question["action"] = {"kind": "search", "offer": offer["search"]["id"]}
    seen = [
        [s["journals"] for s in (values.get("answer") or {}).get("statements", []) if s["journals"]]
        for values in chat.graph.stream(
            {"messages": [studio_message("Search", question, id="q2")]},
            {"configurable": {"thread_id": "t"}},
            stream_mode="values",
        )
    ]
    running = next(journals for journals in seen if journals)
    assert [(j["passages"], j["listed"], j["opened"], j["pages"]) for j in running] == [
        (12, 2, None, [])
    ]
    # The running counts give way to the final ones: never both.
    assert max(map(len, seen)) == 1
    [done] = seen[-1]
    assert done["opened"] == 1 and len(done["pages"]) == 2


def test_a_search_with_no_page_listed_ends_with_empty_counts(world):
    s01 = world["codes"]["s01"]
    chat = Chat(world, request(s01, places=["Sampleton"]), cite=FakeCite("no_page"))
    out = chat.ask("Find the owner, through Sampleton.", [s01])
    _, missing, step = out["answer"]["statements"]
    assert missing["text"].startswith("Searched, not found: the owner of")
    assert step["text"].startswith("No page in our journals mentions its name or towns")
    assert step["journals"] == {
        "passages": 0,
        "listed": 0,
        "strength": None,
        "empty": None,
        "queries": [],
        "opened": 0,
        "pages": [],
    }


@pytest.mark.parametrize(
    ("script", "line"),
    [("journals_down", "journals_unreachable"), ("failed", "failed")],
)
def test_a_search_that_failed_is_one_line_that_names_what_failed(world, script, line):
    s01 = world["codes"]["s01"]
    chat = Chat(world, request(s01, places=["Sampleton"]), cite=FakeCite(script))
    out = chat.ask("Find the owner, through Sampleton.", [s01])
    assert lines(out)[1:] == [CITE_LINES[line]]
    assert out["cite"]["runs"][-1]["outcome"] == "cite could not search it"


@pytest.mark.parametrize(
    ("page", "words"),
    [
        ("366", "Example Gas Journal 1931-03-12, p. 366 (Our journals)"),
        (None, "Example Gas Journal 1931-03-12 (Our journals)"),
    ],
)
def test_a_finding_names_our_journals_and_the_printed_page_when_known(page, words):
    found = Finding(
        handle="F1",
        section_id="s",
        attribute="owner",
        value="Example Co.",
        date_words="as of 12 March 1931",
        quote="Example Co. owns it.",
        source="Our journals",
        title="Example Gas Journal 1931-03-12",
        page=page,
        date="1931-03-12",
        url="https://example.org",
        confidence=0.8,
    )
    assert reference(found) == words
