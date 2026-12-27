"""What the style check of the evals catches, one thing at a time."""

import pytest

from evals import style, written
from evals.world import load_world


def _found(text: str, *others: str) -> list[str]:
    kinds = [{"kind": kind, "text": "Who owns what"} for kind in others]
    return style.problems({"statements": [{"kind": "answer", "text": text}, *kinds]})


@pytest.mark.parametrize(
    "text",
    [
        "Example Gas Co. owns it.",
        "What is recorded:\n- Owner: Example Gas Co., 1938\n- Unknown: name and operator",
    ],
)
def test_a_short_answer_and_a_list_read_well(text):
    assert _found(text) == []


@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("Sure, Example Gas Co. owns it.", "opens"),
        ("Based on the data, Example Gas Co. owns it.", "opens"),
        ("Example Gas Co. owns it. Let me know if you want more.", "closes"),
        ("**Example Gas Co.** owns it.", "marks"),
        ("# Owner\nExample Gas Co. owns it.", "marks"),
        ("word " * 81, "81 words"),
        ("Known:\n" + "- Owner: Example\n" * 9, "a list of 9"),
        ("Known:\n- " + "word " * 19, "a line of 19"),
    ],
)
def test_each_way_to_read_badly_is_said(text, said):
    [problem] = _found(text)
    assert said in problem


def test_beside_a_drawing_one_or_two_sentences_and_no_list():
    assert _found("Most have no owner. The rest have one.", "widget") == []
    assert _found("One. Two. Three.", "widget") and _found("Known:\n- Owner: Example", "widget")


@pytest.mark.parametrize(
    "text",
    [
        "Example Pipe Line Co. owns it, as of 1932. No operator is known.",
        "It rests on Example Gazette, vol. 32 no. 3, p. 41, which is accepted.",
        'The source says: "It is built. It is long. It runs." That is all.',
    ],
)
def test_a_company_a_page_and_a_quotation_do_not_end_a_sentence(text):
    assert _found(text, "widget") == []


def test_only_the_models_own_words_are_read():
    assert style.problems({"statements": [{"kind": "failure", "text": "Sure, let me know"}]}) == []


WORLD = load_world("small")


def _judged(text: str) -> list[str]:
    statement = {"kind": "answer", "text": text, "refs": []}
    return written.problems("s", statement, WORLD, [WORLD["codes"]["s02"]], "What is known?", "")


def test_the_judge_takes_a_true_list():
    text = (
        "What is recorded:\n- Owner: Example Pipe Line Co.\n- Diameter: 20 in\n"
        "- First shown: the 1932 map\n- Unknown: operator"
    )
    assert _judged(text) == []
    assert _judged("- Same: both are 20 in\n- Different: nothing") == []


@pytest.mark.parametrize(
    "line",
    ["Unknown: owner", "Operator: Example Pipe Line Co.", "Owner: Acme Gas", "Diameter: 12 in"],
)
def test_the_judge_catches_a_false_line_in_a_list(line):
    assert _judged(f"What is recorded:\n- {line}")
