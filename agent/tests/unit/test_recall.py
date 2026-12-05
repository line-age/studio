"""What the person asked earlier (R16): listed in their words, or asked again and read
now. Code writes both; the model only picks the kind and, for one asked again, its
handle (Q1). On the small world every route is asserted by "Jordan Sample"."""

import pytest
from langchain_core.messages import HumanMessage
from langgraph.checkpoint.memory import InMemorySaver

from evals.fake_store import FakeStore, load_world
from src.agent.graph import build_graph
from src.agent.question import earlier_questions
from src.answer.render import (
    ASKED_LIST,
    Read,
    Unfillable,
    asked_before,
    render_statement,
)
from src.answer.schemas import DraftStatement
from tests.support import recording

NAME = "Jordan Sample"
LISTED = "Earlier in this chat you asked, oldest first:"


def draft(kind, value=None, refs=()):
    return {"statements": [{"kind": kind, "text": "", "refs": list(refs), "value": value}]}


def traced(feature_id):
    return draft("traced", refs=[{"key": "s", "type": "feature", "id": feature_id}])


@pytest.fixture
def world():
    return load_world("small")


def chat(world, model):
    graph = build_graph(store=FakeStore(world).client(), model=model)
    graph.checkpointer = InMemorySaver()
    config = {"configurable": {"thread_id": "t"}}
    count = iter(range(1, 100))

    def ask(words, about=(), action=None):
        question = {"words": words, "about": [{"kind": "section", "id": i} for i in about]}
        if action:
            question["action"] = action
        n = next(count)
        message = HumanMessage(words, id=f"q{n}", additional_kwargs={"question": question})
        return graph.invoke({"messages": [message]}, config)

    return ask


def texts(out):
    return [s["text"] for s in out["answer"]["statements"]]


def two_questions(world, *more):
    s02, s05 = world["codes"]["s02"], world["codes"]["s05"]
    model = recording(traced(s02), traced(s05), *more)
    ask = chat(world, model)
    ask("Who traced this section?", [s02])
    ask("And who traced this one?", [s05])
    return model, ask


def test_the_earlier_questions_are_listed_oldest_first_in_the_persons_words(world):
    _, ask = two_questions(world, draft("asked_before"))
    out = ask("What did I ask before?")
    [statement] = out["answer"]["statements"]
    assert statement["kind"] == "asked_before"
    assert statement["text"] == (
        f"{LISTED}\n- “Who traced this section?”\n- “And who traced this one?”"
    )


def test_the_model_is_shown_the_earlier_questions_by_handle(world):
    model, ask = two_questions(world, draft("asked_before"))
    ask("What did I ask before?")
    assert "Q1: Who traced this section?" in model.sent[2]
    assert "Q2: And who traced this one?" in model.sent[2]
    assert "Q1:" not in model.sent[0]  # nothing was asked before the first question


def test_an_earlier_question_asked_again_is_read_now_and_answered(world):
    s02 = world["codes"]["s02"]
    model, ask = two_questions(world, draft("asked_again", "Q1"), traced(s02))
    out = ask("Ask my first question again.")
    said = texts(out)
    assert said[0] == "Asked again, and read now: “Who traced this section?”"
    assert said[1].endswith(f"was traced by {NAME}.")
    assert [s["kind"] for s in out["answer"]["statements"]] == ["asked_again", "traced"]
    # Two model calls for it: choosing the question, then answering it as it was asked,
    # with its own attached section and no list of earlier questions.
    assert len(model.sent) == 4
    assert "Q1:" not in model.sent[3]
    assert "Who traced this section?" in model.sent[3]


def test_a_question_asked_again_is_not_kept_in_the_thread(world):
    s02 = world["codes"]["s02"]
    _, ask = two_questions(world, draft("asked_again", "q1"), traced(s02), draft("asked_before"))
    again = ask("Ask my first question again.")
    assert all(not m.id.endswith("-again") for m in again["messages"])
    assert again["answers"] == "q3"
    assert again["messages"][-1].id == "answer-q3"
    # The request to ask again is a question of its own; its re-asking is not.
    listed = texts(ask("What have I asked?"))[0]
    assert listed.count("“") == 3
    assert listed.endswith("“Ask my first question again.”")


def test_a_handle_that_names_no_earlier_question_is_not_shown(world):
    _, ask = two_questions(world, draft("asked_again", "Q7"), draft("asked_again", "Q7"))
    out = ask("Ask the seventh one again.")
    [statement] = out["answer"]["statements"]
    assert statement["kind"] == "failure"
    assert any("asked_again puts the handle" in p for block in out["blocked"] for p in block)


def test_asked_again_beside_another_statement_is_not_shown(world):
    s02 = world["codes"]["s02"]
    both = {"statements": [*draft("asked_again", "Q1")["statements"], *traced(s02)["statements"]]}
    _, ask = two_questions(world, both, both)
    out = ask("Ask my first question again, and who traced it?", [s02])
    assert out["answer"]["statements"][0]["kind"] == "failure"
    assert any("must be the whole answer" in p for block in out["blocked"] for p in block)


def test_with_nothing_asked_before_the_list_says_so(world):
    out = chat(world, recording(draft("asked_before")))("What did I ask before?")
    assert texts(out) == ["You have not asked anything earlier in this chat."]


def test_a_long_chat_lists_only_its_latest_questions_and_offers_only_those():
    earlier = [f"Question {n}?" for n in range(1, ASKED_LIST + 3)]
    text = asked_before(earlier)
    assert text.startswith(f"Your last {ASKED_LIST} questions in this chat, oldest first:")
    assert "“Question 1?”" not in text
    assert text.endswith(f"“Question {ASKED_LIST + 2}?”")
    read = Read()
    read.earlier = earlier
    again = DraftStatement(kind="asked_again", text="", value="Q3")
    assert "Question 3?" in render_statement(again, read).text
    for value in ("Q1", "Q2", None, "Q", f"Q{ASKED_LIST + 3}"):
        with pytest.raises(Unfillable):
            render_statement(DraftStatement(kind="asked_again", text="", value=value), read)


def test_a_button_press_and_a_question_asked_again_are_not_earlier_questions():
    def message(n, question, **more):
        return HumanMessage(
            question["words"], id=f"q{n}", additional_kwargs={"question": question, **more}
        )

    messages = [
        message(1, {"words": "Who owns it?"}),
        message(2, {"words": "", "action": {"kind": "fresh_start"}}),
        message(3, {"words": "Who owns it?"}, again=True),
        message(4, {"words": "   "}),
        message(5, {"words": "How long is it?"}),
        message(6, {"words": "After the current one"}),
    ]
    found = earlier_questions(messages, messages[4])
    assert [q.words for q in found] == ["Who owns it?"]
