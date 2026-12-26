"""What a review found: values given to the wrong section in a comparison or a list, a held
fact called unknown in a list, and a change refused, retried or drawn beside a question."""

import pytest

from evals.world import load_world
from src.answer.render import feature_name
from src.flows.view_flow import read_intent
from tests.unit.test_answer_style import COMPANY, _answer, _filter, said

OTHER = "Sample Gas Co."


@pytest.fixture
def world():
    return load_world("small")


NOT_ALL = "I could not do the rest of what you asked. Ask for it on its own."


def _name(world, code: str) -> str:
    return feature_name(world["features"][world["codes"][code]])


def _shown(world, text: str, *about: str) -> bool:
    fine = _answer("No source gives its operator.")
    statements = said(world, "Compare these", _answer(text), fine, about=about)
    return statements[0]["text"] == text


class TestAValueInAComparison:
    def test_each_value_with_its_own_section_is_shown(self, world):
        a, b = _name(world, "s02"), _name(world, "s20")
        for text in (
            f"- Different: owner, {COMPANY} for {a} and {OTHER} for {b}",
            f"- Different: owner is {COMPANY} for {a}, {OTHER} for {b}",
            f"{COMPANY} for {a} and {OTHER} for {b}.",
        ):
            assert _shown(world, text, "s02", "s20"), text

    def test_values_swapped_are_sent_back(self, world):
        a, b = _name(world, "s02"), _name(world, "s20")
        for text in (
            f"- Different: owner, {OTHER} for {a} and {COMPANY} for {b}",
            f"- Different: owner: {OTHER} for {a}, {COMPANY} for {b}",
            f"What differs:\n- Owner: {COMPANY} for {a}, {COMPANY} for {b}",
            f"{OTHER} for {a}.",
        ):
            assert not _shown(world, text, "s02", "s20"), text

    def test_a_value_under_another_fact_is_sent_back(self, world):
        a = _name(world, "s02")
        assert not _shown(world, f"- Different: operator, {COMPANY} for {a}", "s02", "s20")

    def test_same_is_said_of_every_one_attached(self, world):
        for text in (
            f"- Same: owner, {COMPANY}",
            f"- Same: both are owned by {COMPANY}",
            f"What is recorded:\n- Same: {COMPANY}",
        ):
            assert not _shown(world, text, "s02", "s20"), text
        assert _shown(world, "- Same: diameter, 20 in", "s02")


class TestAListForSeveral:
    def test_a_value_none_of_them_has_under_that_fact_is_sent_back(self, world):
        assert not _shown(world, f"What is recorded:\n- Operator: {COMPANY}", "s02", "s10")

    def test_a_value_one_of_them_has_is_shown(self, world):
        assert _shown(world, f"What is recorded:\n- Owner: {COMPANY}", "s02", "s10")


@pytest.mark.parametrize(
    "line",
    ["no source says", "none recorded", "none", "no source gives it", "not given", "none known"],
)
def test_a_held_fact_is_not_called_unknown_in_a_list(world, line):
    assert not _shown(world, f"What is recorded:\n- Owner: {line}", "s02")
    assert _shown(world, f"What is recorded:\n- Operator: {line}", "s02")


def _style(fact: str, **more) -> tuple[str, dict]:
    return "set_style", {"action": "colour_by", "fact": fact, **more}


OWNS = _answer(f"{COMPANY} owns it.")


def _kinds(statements: list[dict]) -> list[str]:
    return [s["kind"] for s in statements]


class TestAChangeRefused:
    ASKED = "filter to Atlantis, and who owns this?"

    def test_is_still_said_when_the_answer_is_sent_back(self, world):
        refused = [_filter("Atlantis", also_asked=True)]
        out = said(world, self.ASKED, refused, _answer("Acme Gas owns it."), OWNS, about=("s02",))
        assert [s["text"] for s in out] == [NOT_ALL, f"{COMPANY} owns it."]

    def test_is_said_beside_another_of_the_same_tool(self, world):
        calls = [_style("shoe", also_asked=True), _style("owner", also_asked=True)]
        out = said(world, self.ASKED, calls, OWNS, about=("s02",))
        assert _kinds(out) == ["view_change", "refusal", "answer"]

    def test_put_right_without_the_flag_is_made_once_and_answered(self, world):
        first, again = [_filter("Oklahomaa", also_asked=True)], [_filter("Oklahoma")]
        out = said(world, self.ASKED, first, again, OWNS, about=("s02",))
        assert _kinds(out) == ["view_change", "answer"]

    def test_put_right_by_another_tool_is_made(self, world):
        first = [("find_sections", {"state": "Oklahomaa", "then": "filter", "also_asked": True})]
        again = [_filter("Oklahoma", also_asked=True)]
        out = said(world, self.ASKED, first, again, OWNS, about=("s02",))
        assert _kinds(out) == ["view_change", "answer"]

    def test_a_read_refused_is_no_change(self, world):
        read = [("find_sections", {"state": "Atlantis", "also_asked": True})]
        out = said(world, self.ASKED, read, OWNS, about=("s02",))
        assert _kinds(out) == ["answer"]

    def test_a_flag_on_one_call_only_still_answers(self, world):
        calls = [_filter("Atlantis", also_asked=True), _style("owner")]
        out = said(world, self.ASKED, calls, OWNS, about=("s02",))
        assert _kinds(out) == ["view_change", "refusal", "answer"]


def test_the_map_keeps_one_colouring_and_the_reply_says_so(world):
    red = {"action": "colour", "target": "line", "line_name": "Alder", "colour": "red"}
    blue = {**red, "line_name": "Birch", "colour": "blue"}
    out = said(
        world, "Could Alder be red with Birch in blue?", [("set_style", red), ("set_style", blue)]
    )
    assert _kinds(out) == ["view_change", "refusal"]
    assert out[0]["view"]["colour_set"]["named"] == "Birch"


def test_a_table_drawn_under_the_change_is_not_drawn_again(world):
    lacking = {"lacking": "owner"}
    out = said(
        world,
        "select those with no owner and which are they?",
        [("find_sections", {**lacking, "then": "select", "also_asked": True})],
        [("find_sections", lacking)],
        _answer("11 sections have no known owner."),
    )
    assert _kinds(out).count("widget") == 1


@pytest.mark.parametrize(
    "words",
    [
        "zoom to Colorado - who owns this?",
        "zoom to Colorado & who owns this?",
        "zoom to Colorado and give me the owner of this",
        "zoom to Colorado\nwho owns this",
        "zoom to Colorado: who owns this?",
        "zoom to Colorado (who owns this?)",
        "zoom to Colorado, whats this",
        "zoom to Colorado. I want to know who owns it",
        "zoom to Colorado and explain this section",
        "hide Example trunk line? who owns it?",
    ],
)
def test_a_question_joined_any_way_goes_to_the_model(words):
    assert read_intent(words) is None


@pytest.mark.parametrize(
    "words",
    ["zoom to Bell and Howe", "zoom to Winston-Salem, North Carolina", "hide Alder-Birch line"],
)
def test_a_name_with_a_joining_word_is_still_read(words):
    assert read_intent(words) is not None
