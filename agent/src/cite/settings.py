"""Environment settings and config files, loaded independently of the working directory."""

import os
import tomllib
from pathlib import Path

from src.cite.schemas import Confidence, Vocab
from src.cite.sources.base import Source

ROOT = Path(__file__).resolve().parent
CONFIG = ROOT / "config"
# The service's folder (agent/). Run results and the page cache go under its .data/,
# which git ignores.
AGENT = ROOT.parents[1]
DATA = AGENT / ".data" / "cite"
WEB_CACHE = DATA / "web"
# Documents recorded once, read only with offline=True: by tests, evals and scripts,
# never by a search the service runs.
FIXTURE_WEB = AGENT / "tests" / "cite" / "fixtures" / "web"
RUNS = DATA / "runs"

DEFAULT_MODEL = "anthropic:claude-sonnet-5-5"
# USD for one web search by the model (platform.claude.com pricing, read 2026-11-24:
# $10 per 1,000 searches; the results are also billed as input tokens).
WEB_SEARCH_USD = 0.01

# USD per million input/output tokens, for the cost line in results.
PRICES = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-haiku-5-5": (0.10, 0.50),
}

# Sent with every page fetched. Set CITE_USER_AGENT to add a contact address.
USER_AGENT = os.getenv("CITE_USER_AGENT") or "lineage-cite/0.1"


def agent_model_name() -> str:
    return os.getenv("CITE_AGENT_MODEL") or DEFAULT_MODEL


def judge_model_name() -> str:
    return os.getenv("CITE_JUDGE_MODEL") or DEFAULT_MODEL


def offline() -> bool:
    return os.getenv("CITE_OFFLINE", "0").strip().lower() in ("1", "true", "yes")


def corpus_url() -> str | None:
    return (os.getenv("CITE_CORPUS_URL") or "").strip() or None


def load_vocab(path: Path = CONFIG / "vocab.toml") -> Vocab:
    with path.open("rb") as f:
        return Vocab.model_validate(tomllib.load(f))


def load_sources(path: Path = CONFIG / "sources.toml") -> list[Source]:
    with path.open("rb") as f:
        return [Source(**entry) for entry in tomllib.load(f)["sources"]]


def load_confidence(path: Path = CONFIG / "confidence.toml") -> Confidence:
    with path.open("rb") as f:
        return Confidence.model_validate(tomllib.load(f))
