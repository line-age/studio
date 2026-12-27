"""A failure line says what failed (R12): a model that refuses the key or has no credit
left never reads "try again", a slow or busy model says so, and a search that cannot
start never first says it is searching. Code-written lines; no model is called."""

import anthropic
import httpx2
import pytest
from langchain_core.runnables import RunnableConfig

from evals.world import FakeCite, load_world
from src.answer.render import FIXED_LINES
from src.cite.local import LocalCite
from src.cite.sources.base import SourceUnavailable
from src.flows.cite_flow import CITE_LINES
from tests.cite import support as cite
from tests.cite.corpus_support import HITS, MARCH_38, Corpus, answer, corpus_context
from tests.support import studio_message
from tests.unit.test_cite import Chat, offered, request
from tests.unit.test_cite_local import LiveChat
from tests.unit.test_model_retry import _ask, _unknown_owner, failing


def _request():
    return httpx2.Request("POST", "https://model.invalid/v1/messages")


def _status(cls, code, message="model said no"):
    return cls(message, response=httpx2.Response(code, request=_request()), body=None)


NO_ACCESS = [
    _status(anthropic.AuthenticationError, 401),
    _status(anthropic.PermissionDeniedError, 403),
    _status(anthropic.APIStatusError, 402, "billing_error"),
    _status(anthropic.BadRequestError, 400, "Your credit balance is too low"),
    _status(anthropic.EnforcedSpendLimitReachedError, 429),
]


def s01():
    return load_world("small")["codes"]["s01"]


# The answer ------------------------------------------------------------------------------


@pytest.mark.parametrize("error", NO_ACCESS, ids=lambda e: f"{type(e).__name__}")
def test_a_model_that_refuses_the_key_or_has_no_credit_says_trying_again_will_not_help(error):
    model = failing(
        [error, error], [("read_feature", {"feature_id": s01()})], _unknown_owner(s01())
    )
    statements, _ = _ask(model)
    assert statements[0]["text"] == FIXED_LINES["model_no_access"]
    assert "try again" not in statements[0]["text"].lower()


def test_no_access_is_not_tried_a_second_time():
    error = _status(anthropic.EnforcedSpendLimitReachedError, 429)
    model = failing([error], [("read_feature", {"feature_id": s01()})], _unknown_owner(s01()))
    statements, _ = _ask(model)
    assert statements[0]["text"] == FIXED_LINES["model_no_access"]


@pytest.mark.parametrize(
    "errors",
    [
        [anthropic.APITimeoutError(request=_request())],
        [_status(anthropic.GatewayTimeoutError, 504)] * 2,
    ],
    ids=["client timeout", "gateway timeout, tried twice"],
)
def test_a_model_that_took_too_long_says_so(errors):
    model = failing(errors, _unknown_owner(s01()))
    statements, _ = _ask(model)
    assert statements[0]["text"] == FIXED_LINES["model_timed_out"]


@pytest.mark.parametrize(
    "error",
    [_status(anthropic.RateLimitError, 429), _status(anthropic.OverloadedError, 529)],
    ids=lambda e: type(e).__name__,
)
def test_a_model_busy_twice_says_it_is_busy(error):
    model = failing([error, error], _unknown_owner(s01()))
    statements, _ = _ask(model)
    assert statements[0]["text"] == FIXED_LINES["model_busy"]


def test_any_other_failure_keeps_todays_line():
    model = failing([ValueError("bad output")], _unknown_owner(s01()))
    statements, _ = _ask(model)
    assert statements[0]["text"] == FIXED_LINES["model_failed"]


# The search ------------------------------------------------------------------------------


@pytest.fixture
def world():
    return load_world("small")


def press(chat, world):
    out = chat.ask(
        "Find who owned it; it runs through Sampleton.", [world["codes"]["s01"]], press=False
    )
    offer = offered(out)["search"]["id"]
    return chat.ask("Search", action={"kind": "search", "offer": offer}, press=False)


def searched(out):
    return [s["text"] for s in out["answer"]["statements"] if s["kind"] == "searched"]


def journals(model, cache):
    """The engine on journals that answer: only its model fails."""
    return LocalCite(lambda: corpus_context(model, Corpus(answer(*HITS, total=12)), cache))


class Refusing(cite.ScriptedModel):
    def _generate(self, *args, **kwargs):
        raise _status(anthropic.AuthenticationError, 401)


def test_a_search_whose_model_refuses_the_key_says_searching_again_will_not_help(world, tmp_path):
    service = journals(Refusing(messages=iter([])), tmp_path)
    chat = LiveChat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=service)
    lines = searched(press(chat, world))
    assert lines[0] == CITE_LINES["failed_no_access"]


def test_a_search_that_cannot_make_its_model_says_what_failed(world):
    def no_credentials():
        raise anthropic.CredentialsError("no key")

    chat = LiveChat(
        world, request(world["codes"]["s01"], places=["Sampleton"]), cite=LocalCite(no_credentials)
    )
    assert searched(press(chat, world)) == [CITE_LINES["failed_no_access"]]


def test_a_search_whose_model_timed_out_says_so(world, tmp_path):
    class Slow(cite.ScriptedModel):
        def _generate(self, *args, **kwargs):
            raise anthropic.APITimeoutError(request=_request())

    service = journals(Slow(messages=iter([])), tmp_path)
    chat = LiveChat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=service)
    assert searched(press(chat, world))[0] == CITE_LINES["failed_timed_out"]


def test_a_search_whose_pages_did_not_open_says_so_and_never_not_found(
    world, tmp_path, monkeypatch
):
    monkeypatch.setattr("time.sleep", lambda _: None)
    model = cite.scripted([("read_page", {"url": MARCH_38})], "Done.")
    ctx = corpus_context(model, Corpus(answer(*HITS)), tmp_path)

    def down(url):
        raise SourceUnavailable("archive.org did not answer")

    monkeypatch.setattr(ctx.source, "get", down)
    service = LocalCite(lambda: ctx)
    chat = LiveChat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=service)
    assert searched(press(chat, world)) == [CITE_LINES["failed_pages_unavailable"]]


def test_a_search_that_cannot_start_never_first_says_it_is_searching(world, monkeypatch):
    monkeypatch.setattr("src.agent.nodes.cite.LONGEST_WAIT", 0)
    service = FakeCite()
    chat = Chat(world, request(world["codes"]["s01"], places=["Sampleton"]), cite=service)
    out = chat.ask(
        "Find who owned it; it runs through Sampleton.", [world["codes"]["s01"]], press=False
    )
    offer = offered(out)["search"]["id"]
    service.busy = True
    chat.n += 1
    question = {"words": "Search", "about": [], "action": {"kind": "search", "offer": offer}}
    message = studio_message("Search", question, id=f"q{chat.n}")
    config: RunnableConfig = {"configurable": {"thread_id": "t"}, "recursion_limit": 200}
    shown = [
        s["text"]
        for state in chat.graph.stream({"messages": [message]}, config, stream_mode="values")
        for s in (state.get("answer") or {}).get("statements") or []
    ]
    assert shown and not any(text.startswith("Searching") for text in shown)
    assert shown[-1] == CITE_LINES["busy"]
