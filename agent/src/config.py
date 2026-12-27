"""Settings, read from the environment, and the Agent's fixed limits. No key or token has
a default."""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

# The service's folder (agent/), where .env, contract/ and data/ live.
ROOT = Path(__file__).resolve().parents[1]

MAX_QUESTION_CHARS = 4000

# The most years one cite search reads (owner, 2026-11-14): about 104 weekly issues.
CITE_WINDOW_YEARS = 2
# The most one search may do, as cite sets it (its agent_limits.py). Said on the search
# card before the press; what a run used comes back in cite's result.
CITE_WEB_SEARCHES = 6
CITE_PAGE_READS = 6

# The most tool calls one try at one question may make, and the most model calls. Past
# the tool limit a call is refused and the model has to answer from what it has, so the
# model limit leaves room for that answer.
TOOL_CALLS = 4
MODEL_CALLS = TOOL_CALLS + 2

# Full context for this many sections per question; the rest get their claims (owner,
# 2026-11-14).
CONTEXT_FOR = 3

# The most things one question may attach (as many as one change may hold). Past it
# nothing is read: 200 sections come to about 98,000 tokens in, measured on a local store
# on 2026-11-24 (estimate from characters), and every further model call sends it again.
MAX_ATTACHED = 200
# Features the model sees whole in one question; past them it sees each claim without its
# citations, which code still shows with the answer. Citations were about 40% of a
# section's claims as shown (60 sections, same store and day).
FULL_VIEWS = 10

# How much of the chat the model is shown, to know what the person means.
HISTORY_TURNS = 4
HISTORY_ANSWER_CHARS = 500
HISTORY_QUESTION_CHARS = 300

CLASSIFY_SECONDS = 1.5
CLASSIFY_SURE = 0.9
CLASSIFY_MODEL = "gpt-6-luna"

# How long one pass of `follow_cite_search` waits for news before the graph shows what it has.
CITE_POLL_SECONDS = 2.0
# Step lines kept from a search: the latest ones, as a person follows them.
CITE_STEPS = 40


@dataclass(frozen=True)
class Settings:
    model: str
    # The read client sends GET only.
    store_url: str
    # The Agent's own read token for store (a pipeline token, starts with lgt_). Empty:
    # no token is sent, for a store that takes a request without one (development).
    store_token: str = field(default="", repr=False)
    # Search runs cite's engine in this process. SEARCH=off: no search can start, and
    # pressing Search says the search could not finish.
    search: bool = True
    # A second store token, minted for the pipeline `cite@<version>`: the only one that
    # writes, and only a finding the person pressed Propose on (plan D7).
    cite_store_token: str = field(default="", repr=False)
    # Where the served Agent appends its flags (src/agent/flags.py), one JSON line each.
    # AGENT_FLAGS_LOG=off: none are kept. On a real stack the file names sections, so it
    # is kept like the threads: ignored by git, never shared.
    flags_log: Path | None = None
    openai_key: str = field(default="", repr=False)
    classify_model: str = CLASSIFY_MODEL


TRACING_VARIABLES = (
    "LANGSMITH_TRACING",
    "LANGSMITH_TRACING_V2",
    "LANGCHAIN_TRACING_V2",
)
# LangChain's retired first tracer. Always off: on, LangChain refuses every run made with
# tracing turned off, and the search engine always runs so.
RETIRED_TRACING = "LANGCHAIN_TRACING"


_ON = ("1", "true", "yes", "on")


class TracingNotAllowed(RuntimeError):
    pass


def tracing_wanted(env: Mapping[str, str]) -> bool:
    return env.get("AGENT_TRACING", "").strip().lower() in _ON


def tracing_environment(env: Mapping[str, str]) -> dict[str, str]:
    """Every tracing variable, set from the one switch AGENT_TRACING.

    A trace holds what the Agent read from store, so it must never start by accident.
    Left alone, the server turns tracing on by itself when it finds a LangSmith key, and
    an old `LANGCHAIN_TRACING_V2=true` in a shell wins over `LANGSMITH_TRACING=false`.
    `serve.py` applies this before the server starts, which is the only moment it works.
    """
    value = "true" if tracing_wanted(env) else "false"
    return dict.fromkeys(TRACING_VARIABLES, value) | {RETIRED_TRACING: "false"}


def refuse_undecided_tracing(env: Mapping[str, str] | None = None) -> None:
    """Refuse to load the graph if tracing is on and AGENT_TRACING did not turn it on.

    This is what stops a server started some other way (plain `langgraph dev` with a
    LangSmith key in the shell) from sending store's data out.
    """
    env = os.environ if env is None else env
    on = [
        name
        for name in (*TRACING_VARIABLES, RETIRED_TRACING)
        if env.get(name, "").strip().lower() in _ON
    ]
    if on and not tracing_wanted(env):
        raise TracingNotAllowed(
            f"Tracing is on ({', '.join(on)}) but AGENT_TRACING is not. A trace holds what "
            "the Agent reads from store. Start the service with `uv run python serve.py`, "
            "which turns tracing off unless AGENT_TRACING=true."
        )


def load() -> Settings:
    return Settings(
        model=os.environ.get("AGENT_MODEL", "anthropic:claude-sonnet-5-5"),
        store_url=os.environ.get("STORE_URL", "http://localhost:47110").rstrip("/"),
        search=os.environ.get("SEARCH", "on").strip().lower() not in ("off", "0", "false", "no"),
        store_token=os.environ.get("STORE_TOKEN", ""),
        cite_store_token=os.environ.get("STORE_CITE_TOKEN", ""),
        flags_log=_flags_log(os.environ.get("AGENT_FLAGS_LOG", "")),
        openai_key=os.environ.get("AGENT_OPENAI_API_KEY", "").strip(),
        classify_model=os.environ.get("CLASSIFY_MODEL", "").strip() or CLASSIFY_MODEL,
    )


FLAGS_LOG = Path(__file__).resolve().parents[1] / ".flags" / "flags.jsonl"


def _flags_log(value: str) -> Path | None:
    value = value.strip()
    if value.lower() in ("off", "0", "false", "no"):
        return None
    return Path(value) if value else FLAGS_LOG


# The key a tool sets in its artifact when the call repeats one already made.
REPEAT = "repeat"
ANSWER_NEXT = "answer_next"
