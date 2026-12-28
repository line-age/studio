"""What cite searches in each network, one entry per network (plan 2026-12-06-003,
phase 1). A network is searched the way its entry says; a new network is a new entry.

Natural gas is what cite was built for. Oil and refined products are searched the same
way today, each with what its line carries. Every network shares cite's one list of
sources and its prompt until one needs others: those become fields of the entry then.
"""

import re
from dataclasses import dataclass

from src.answer.finding_facts import FindingFact
from src.clients.value_rules import RULES, UNIT_WORDS, fact_label, fact_words, stated_facts
from src.json_types import Json


@dataclass(frozen=True)
class CiteNetwork:
    # What the line carries, in cite's words (its vocabulary's line types).
    line_type: str
    # The facts looked for when the person names none, by store key.
    facts: tuple[str, ...]


@dataclass(frozen=True)
class CiteFact:
    cite: str
    finding: FindingFact
    offer: str
    asked: re.Pattern[str]


CITE_FACTS = {
    "owner": CiteFact(
        cite="Ownership",
        finding="owner",
        offer="the owner",
        asked=re.compile(r"\bown", re.IGNORECASE),
    ),
    "diameter": CiteFact(
        cite="Size",
        finding="diameter",
        offer="the diameter",
        asked=re.compile(r"\b(diameter|size|inch|in\.)", re.IGNORECASE),
    ),
    "status": CiteFact(
        cite="YearConstructed",
        finding="built",
        offer="when it was built",
        asked=re.compile(r"\b(built|laid|construct|complet|when)", re.IGNORECASE),
    ),
}
_FACTS = tuple(CITE_FACTS)

# What a fact means, where its name alone is not enough to tell a passage about it from
# one about another. A fact with no entry is described by its name.
MEANS = {
    "operator": (
        "The company the passage says operated or ran the line. A company it only says "
        "owned, built, laid or bought the line is not its operator."
    ),
    "name": (
        "The line's own name, as the passage calls it. The company's name alone is not the "
        "line's name."
    ),
}
# What a page writes beside a fact, to find the pages that speak of it.
BESIDE = {"operator": ["operated by", "operates", "operating", "operator"]}
_ASKED = {
    "operator": re.compile(r"\boperat", re.IGNORECASE),
    "name": re.compile(
        r"\b(?:its|the|their) names?\b|\bwhat\b.*\b(?:called|named)\b", re.IGNORECASE
    ),
}
_KINDS = {"text": "words", "quantity": "number", "enum": "choice"}

CITE_NETWORKS = {
    "gas": CiteNetwork(line_type="natural gas", facts=_FACTS),
    "oil": CiteNetwork(line_type="crude oil", facts=_FACTS),
    "refined": CiteNetwork(line_type="refined products", facts=_FACTS),
}


def cite_network(network: str | None) -> CiteNetwork | None:
    """The network's entry, or None: cite does not search it."""
    return CITE_NETWORKS.get(network or "")


def searchable(network: str | None) -> tuple[str, ...]:
    """Every fact a source can be searched for on this network, by store key: the ones
    looked for by default, then the rest of what store's rules let a section have in words,
    a number or a choice. A new attribute in the rules is searchable with nothing added
    here."""
    entry = cite_network(network)
    if entry is None:
        return ()
    return (*entry.facts, *(k for k in stated_facts(network) if k not in entry.facts))


def fact_said(key: str) -> str:
    """A fact in a list of what is searched for: "the owner", "when it was built"."""
    return CITE_FACTS[key].offer if key in CITE_FACTS else f"the {fact_label(key).lower()}"


def said_list(keys: tuple[str, ...] | list[str]) -> str:
    said = [fact_said(k) for k in keys]
    return said[0] if len(said) == 1 else f"{', '.join(said[:-1])} and {said[-1]}"


def facts_named(words: str, network: str | None) -> list[str]:
    """The searchable facts a message names, in the order they are searched."""
    labels = fact_words(network)

    def names(key: str) -> bool:
        if key in CITE_FACTS:
            return bool(CITE_FACTS[key].asked.search(words))
        if key in _ASKED:
            return bool(_ASKED[key].search(words))
        mine = "|".join(re.escape(word) for word, k in labels.items() if k == key)
        return bool(re.search(rf"\b(?:{mine})\b", words, re.IGNORECASE))

    return [key for key in searchable(network) if names(key)]


def described(key: str) -> Json | None:
    """A fact cite has no rules of its own for, as cite is told it: what it means and what
    kind of value to look for, from store's rules. None for the facts cite knows."""
    if key in CITE_FACTS:
        return None
    rule = RULES[key]
    label = fact_label(key).lower()
    units: list[str] = rule["units"] or []
    return {
        "key": key,
        "kind": _KINDS[rule["value_type"]],
        "means": MEANS.get(key, f"The {label} of the line, as the passage states it."),
        "units": {unit: UNIT_WORDS.get(unit, []) for unit in units},
        "choices": rule["enum_values"] or [],
        "beside": BESIDE.get(key, []),
    }
