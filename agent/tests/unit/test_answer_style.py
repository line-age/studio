"""An answer as the person reads it: bullets that are still checked, a change and a question
in one message both answered, the section card the model asks for, and "lines" asked about."""

import pytest

from evals.world import FakeStore, load_world
from src.agent.graph import build_graph
from src.flows.view_flow import read_intent
from tests.support import scripted, studio_message

COMPANY = "Example Pipe Line Co."


@pytest.fixture
def world():
    return load_world("small")


def _answer(text: str, **more) -> dict:
    return {"statements": [{"kind": "answer", "text": text, "refs": [], **more}]}


def _filter(value: str, **more) -> tuple[str, dict]:
    return "set_filters", {"settings": [{"filter": "state", "value": value}], **more}


def said(world, words: str, *steps, about: tuple[str, ...] = ()) -> list[dict]:
    graph = build_graph(
        store=FakeStore(world).client(), model=scripted(*steps), cite=None, writer=None
    )
    attached = [{"kind": "section", "id": world["codes"][c]} for c in about]
    question = {"words": words, "about": attached}
    out = graph.invoke({"messages": [studio_message(words, question, id="q")]})
    return out["answer"]["statements"]


class TestBullets:
    def test_a_fact_a_line_with_its_name_first_is_shown(self, world):
        text = f"What is recorded:\n- Owner: {COMPANY}\n- Diameter: 20 in\n- Unknown: operator"
        [one] = said(world, "Who owns it and how wide is it?", _answer(text), about=("s02",))
        assert one["text"] == text

    def test_an_answer_may_open_with_a_list(self, world):
        text = "- Same: both are 20 in\n- Unknown: operator"
        [one] = said(world, "Compare these", _answer(text), about=("s02",))
        assert one["text"] == text

    @pytest.mark.parametrize(
        "text",
        [
            f"What is recorded:\n- Operator: {COMPANY}",
            "What is recorded:\n- Unknown: name and owner",
            "What is recorded:\n- Acme: owner",
        ],
        ids=["under another fact", "a held fact said unknown", "a name as a label"],
    )
    def test_a_wrong_bullet_is_sent_back(self, world, text):
        good = _answer(f"{COMPANY} owns it.")
        [one] = said(world, "Who owns it?", _answer(text), good, about=("s02",))
        assert one["text"] == f"{COMPANY} owns it."


class TestAChangeAndAQuestion:
    def test_the_change_is_made_and_the_question_answered(self, world):
        change, answer = said(
            world,
            "filter to Oklahoma, and who owns this?",
            [_filter("Oklahoma", also_asked=True)],
            _answer(f"{COMPANY} owns it."),
            about=("s02",),
        )
        assert change["view"]["told"] and change["view"]["filter"] == "set"
        assert answer["text"] == f"{COMPANY} owns it."

    def test_the_change_is_kept_when_the_first_answer_is_sent_back(self, world):
        change, answer = said(
            world,
            "filter to Oklahoma, and who owns this?",
            [_filter("Oklahoma", also_asked=True)],
            _answer("Acme Gas owns it."),
            _answer(f"{COMPANY} owns it."),
            about=("s02",),
        )
        assert change["kind"] == "view_change"
        assert answer["text"] == f"{COMPANY} owns it."

    def test_the_change_is_kept_when_no_answer_passes(self, world):
        change, failure = said(
            world,
            "filter to Oklahoma, and who owns this?",
            [_filter("Oklahoma", also_asked=True)],
            _answer("Acme Gas owns it."),
            _answer("Acme Gas owns it."),
            about=("s02",),
        )
        assert (change["kind"], failure["kind"]) == ("view_change", "failure")

    def test_a_change_never_made_is_said_beside_the_answer(self, world):
        first, second = said(
            world,
            "filter to Atlantis, and who owns this?",
            [_filter("Atlantis", also_asked=True)],
            _answer(f"{COMPANY} owns it."),
            about=("s02",),
        )
        assert first["kind"] == "refusal" and first["text"]
        assert second["text"] == f"{COMPANY} owns it."

    def test_a_set_told_to_be_selected_is_not_offered_again(self, world):
        kinds = [
            s["kind"]
            for s in said(
                world,
                "select the ones with no owner, and who owns this?",
                [("find_sections", {"lacking": "owner", "then": "select", "also_asked": True})],
                _answer(f"{COMPANY} owns it."),
                about=("s02",),
            )
        ]
        assert kinds.count("view_change") == 1 and kinds.count("widget") == 1

    def test_a_change_alone_still_ends_the_turn(self, world):
        [change] = said(world, "filter to Oklahoma", [_filter("Oklahoma")], {"statements": []})
        assert change["kind"] == "view_change"

    @pytest.mark.parametrize(
        "words",
        [
            "zoom to Colorado. And who owns this section?",
            "zoom to Ohio and who owns this?",
            "colour by owner, and which owner has the most?",
            "open the filters. what is a claim?",
        ],
    )
    def test_code_leaves_both_to_the_model(self, words):
        assert read_intent(words) is None

    @pytest.mark.parametrize(
        "words", ["zoom to Colorado", "colour by owner", "clear the filters", "open the filters"]
    )
    def test_code_still_reads_a_change_alone(self, words):
        assert read_intent(words) is not None


class TestTheSectionsCard:
    def test_is_drawn_when_the_model_asks_for_it(self, world):
        line, card = said(
            world, "whats the story here", _answer("It is 20 in.", card=True), about=("s02",)
        )
        assert line["kind"] == "answer" and card["kind"] == "widget"
        assert card["widget"]["blocks"][0]["kind"] == "facts"

    def test_is_not_drawn_from_the_words(self, world):
        statements = said(world, "tell me about it", _answer("It is 20 in."), about=("s02",))
        assert "widget" not in [s["kind"] for s in statements]


def test_lines_asked_about_without_saying_which_is_asked_back(world):
    draft = {"statements": [{"kind": "clarify", "text": "", "topic": "sections_or_lines"}]}
    [one] = said(world, "Which lines have no owner?", draft)
    assert one["kind"] == "clarify"
    assert one["text"] == "Do you mean sections, or whole pipelines?"
