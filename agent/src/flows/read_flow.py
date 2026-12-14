"""Reading store about one section as a whole (Figma `122:140`, "Read store"): code, never
the model, reads from the words whether the person asks what store holds about a section
("what do we know about it?", "tell me about this section"). Then the answer comes with the
section's card, built by code from what was read; a question about one fact ("who owns
it?") is answered in words alone. Reading is free and changes nothing."""

import re

# Words that ask about a thing as a whole, not one fact of it.
_WHOLE = re.compile(
    r"\b("
    r"what (do|does) (we|you|store|lineage) (know|have|hold|say)"
    r"|what is (known|there|held)"
    r"|tell me (about|everything|more)"
    r"|everything (about|on|we know|store)"
    r"|(give me |show me )?(an? )?(summary|overview|rundown)"
    r"|summari[sz]e"
    r"|describe"
    r")\b",
    re.IGNORECASE,
)


def asks_whole(words: str) -> bool:
    """The person asks what store holds about a thing as a whole."""
    return bool(_WHOLE.search(words))


# Words that ask who changed a fact, or its history (Figma `128:429`, "Data activity").
_CHANGED = re.compile(
    r"\bwho\s+(?:has\s+|had\s+|first\s+)?"
    r"(?:set|changed|added|entered|edited|updated|accepted|approved|proposed|rejected|found|put)\b"
    r"|\bhistory\b"
    r"|\bchanges?\s+(?:to|of|on|for)\b"
    r"|\bwhen\s+was\b.*\b(?:set|changed|added|entered|edited|updated|accepted|proposed|rejected)\b",
    re.IGNORECASE,
)
# The facts whose history a person asks for, by the words that name them.
_FACT = re.compile(r"\b(owners?|operators?|diameter|size|name)\b", re.IGNORECASE)
_KEY = {"owner": "owner", "operator": "operator", "diameter": "diameter", "size": "diameter"}


def asks_history(words: str) -> str | None:
    """The fact (store's key) whose changes the person asks about ("who set the owner?",
    "history of its diameter"), or None: a question about what holds now ("who owns
    it?") or the history of a whole thing is not this."""
    if not _CHANGED.search(words):
        return None
    fact = _FACT.search(words)
    if fact is None:
        return None
    word = fact.group(1).lower().rstrip("s")
    return _KEY.get(word, word)
