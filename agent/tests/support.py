"""Shared offline setup: tests never trace and never leave this machine."""

import socket
from contextlib import contextmanager
from unittest.mock import patch

from langsmith import tracing_context


@contextmanager
def offline():
    connect = socket.socket.connect

    def guarded(sock, address):
        if sock.family == socket.AF_UNIX:
            return connect(sock, address)
        host = address[0] if isinstance(address, tuple) else address
        raise AssertionError(
            f"Refused connection to {host}: tests never leave this machine. Use the fake store."
        )

    with tracing_context(enabled=False), patch("socket.socket.connect", guarded):
        yield


# A model that follows a script, so the graph runs offline with no key.

import itertools
import json

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from pydantic import PrivateAttr


class ScriptedModel(GenericFakeChatModel):
    """Answers each model call with the next scripted message; accepts tools and formats."""

    def bind_tools(self, tools, **kwargs):
        return self

    # A fake model answers every call itself, so binding returns it, not a binding.
    def bind(self, **kwargs):  # pyright: ignore[reportIncompatibleMethodOverride]
        return self


_ids = itertools.count()


def scripted(*steps) -> ScriptedModel:
    """Each step is a list of (tool, args) calls, or a final draft as a dict."""
    messages = []
    for step in steps:
        if isinstance(step, dict):
            messages.append(AIMessage(content=json.dumps(step)))
        else:
            calls = [
                {"name": name, "args": args, "id": f"call_{next(_ids)}", "type": "tool_call"}
                for name, args in step
            ]
            messages.append(AIMessage(content="", tool_calls=calls))
    return ScriptedModel(messages=iter(messages))


class Recording(ScriptedModel):
    """A scripted model that keeps every prompt it was sent, as one string per call."""

    _sent: list[str] = PrivateAttr(default_factory=list)

    @property
    def sent(self) -> list[str]:
        return self._sent

    def _generate(self, messages, *args, **kwargs):
        self._sent.append(" ".join(str(m.content) for m in messages))
        return super()._generate(messages, *args, **kwargs)


def recording(*steps) -> Recording:
    """`scripted`, keeping what was sent."""
    return Recording(messages=scripted(*steps).messages)


# The tools as one question's loop runs them: each bound to one context.


class _Bound:
    """One tool, called as `.func(...)` (content and artifact) or `.invoke(call)` (a
    tool message), with the runtime the loop would give it."""

    def __init__(self, tool, context) -> None:
        self.tool, self.context, self.name = tool, context, tool.name

    def func(self, *args, **kwargs):
        from src.tools.question import runtime_for

        return self.tool.func(*args, runtime=runtime_for(self.context, {}, None), **kwargs)

    def invoke(self, call, config=None):
        from src.tools.question import run_tool

        return run_tool(self.tool, call, self.context, config or {})


def bound_tools(store, handles=None, network=None) -> list:
    """The tools in the order the model is shown them, all reading for one question."""
    from src.tools import TOOLS
    from src.tools.handles import Handles
    from src.tools.question import QuestionContext

    context = QuestionContext(store, handles if handles is not None else Handles(), network)
    return [_Bound(t, context) for t in TOOLS]


# A question as Studio sends it: on a message, with the network's key.


def studio_message(words, question, *, id, **more):
    """The message Studio sends for `question`. A test that names no network asks in
    natural gas, as Studio on the local store does; one that names one (None too) keeps
    it, to test what is refused."""
    from langchain_core.messages import HumanMessage

    question = {"network": "gas", **question}
    return HumanMessage(words, id=id, additional_kwargs={"question": question, **more})
