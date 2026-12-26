"""OpenAI's decision model as the classifier, over a fake transport: what is sent, and
what each answer means. No network."""

import json

import httpx
import pytest
from pydantic import ValidationError

from src.agent.classify import Message, Verdict
from src.agent.decisions import URL, openai_decisions
from src.config import load

ASKED = Message(
    words="And its owner?",
    network="gas",
    attached=["section"],
    steers_a_search=True,
    screen="On the screen, 3 sections are selected.",
    recent=["Person (attached: 1): When was it built?"],
)
PLAIN = Message("Hello", None, [], False, "", [])


class OpenAI(httpx.BaseTransport):
    def __init__(self, status=200, **answer):
        self.status, self.answer = status, answer
        self.requests: list[httpx.Request] = []

    def handle_request(self, request):
        self.requests.append(request)
        return httpx.Response(self.status, json={"model": "m", "answers": [self.answer]})


def predicate(probability):
    return OpenAI(type="predicate", name="about_our_app", probability=probability)


@pytest.mark.parametrize(
    ("probability", "relevant", "sure"),
    [
        (0.99, True, True),
        (0.9, True, True),
        (0.89, True, False),
        (0.5, True, False),
        (0.11, False, False),
        (0.1, False, True),
        (0.0, False, True),
    ],
)
def test_the_probability_says_yes_or_no_and_how_sure(probability, relevant, sure):
    assert openai_decisions("k", "m", predicate(probability))(PLAIN) == Verdict(relevant, sure)


@pytest.mark.parametrize("more", [{}, {"probability": 0}])
def test_a_question_the_model_refuses_to_judge_is_not_sure(more):
    refused = OpenAI(type="refusal", name="about_our_app", **more)
    assert not openai_decisions("k", "m", refused)(PLAIN).sure


@pytest.mark.parametrize("probability", [-5, 1.5, "0"])
def test_an_answer_that_is_no_probability_is_never_a_verdict(probability):
    with pytest.raises(ValidationError):
        openai_decisions("k", "m", predicate(probability))(PLAIN)


@pytest.mark.parametrize("status", [401, 429, 500])
def test_a_call_that_fails_raises_and_is_not_tried_again(status):
    down = OpenAI(status, type="refusal")
    with pytest.raises(httpx.HTTPStatusError):
        openai_decisions("k", "m", down)(PLAIN)
    assert len(down.requests) == 1


def test_it_is_sent_one_question_with_all_the_message_carries():
    openai = predicate(1)
    openai_decisions("the-key", "the-model", openai)(ASKED)
    [request] = openai.requests
    assert str(request.url) == URL
    assert request.headers["authorization"] == "Bearer the-key"
    body = json.loads(request.content)
    assert body["model"] == "the-model"
    assert [q["type"] for q in body["questions"]] == ["predicate"]
    assert body["input"] == (
        "Network on screen: gas\n\n"
        "Attached: section\n\n"
        "The last search in this chat can still be steered by a message.\n\n"
        "On the screen, 3 sections are selected.\n\n"
        "Written before, oldest first:\nPerson (attached: 1): When was it built?\n\n"
        "The message to judge:\nAnd its owner?"
    )


def test_a_plain_message_is_sent_with_nothing_else():
    openai = predicate(1)
    openai_decisions("k", "m", openai)(PLAIN)
    sent = json.loads(openai.requests[0].content)["input"]
    assert sent == "Network on screen: none\n\nThe message to judge:\nHello"


def test_only_the_agents_own_key_is_read_and_it_is_never_shown(monkeypatch):
    monkeypatch.delenv("AGENT_OPENAI_API_KEY", raising=False)
    monkeypatch.setenv("OPENAI_API_KEY", "for another program")
    assert load().openai_key == ""
    monkeypatch.setenv("AGENT_OPENAI_API_KEY", " secret ")
    assert load().openai_key == "secret"
    assert "secret" not in repr(load())
