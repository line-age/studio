"""Reading store about who changed a fact: code, never the model, reads from the words whether
the person asks who set it or its history. Then the answer comes with the fact's timeline,
built by code from what was read. Reading is free and changes nothing."""

import re

from src.clients.value_rules import fact_words, words_pattern

# Words that ask who changed a fact, or its history (Figma `128:429`, "Data activity").
_CHANGED = re.compile(
    r"\bwho\s+(?:has\s+|had\s+|first\s+)?"
    r"(?:set|changed|added|entered|edited|updated|accepted|approved|proposed|rejected|found|put)\b"
    r"|\bhistory\b"
    r"|\bchanges?\s+(?:to|of|on|for)\b"
    r"|\bwhen\s+was\b.*\b(?:set|changed|added|entered|edited|updated|accepted|proposed|rejected)\b",
    re.IGNORECASE,
)


def asks_history(words: str, network: str | None) -> str | None:
    """The fact (store's key) whose changes the person asks about ("who set the owner?",
    "history of its owner"), or None: a question about what holds now ("who owns
    it?") or the history of a whole thing is not this."""
    if not _CHANGED.search(words):
        return None
    named = fact_words(network)
    fact = re.search(rf"\b({words_pattern(named)})\b", words, re.IGNORECASE)
    return named[" ".join(fact.group(1).lower().split())] if fact else None
