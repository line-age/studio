"""What cite searches in each network, one entry per network (plan 2026-12-06-003,
phase 1). A network is searched the way its entry says; a new network is a new entry.

Natural gas is what cite was built for. Oil and refined products are searched the same
way today, each with what its line carries. Every network shares cite's one list of
sources and its prompt until one needs others: those become fields of the entry then.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class CiteNetwork:
    # What the line carries, in cite's words (its vocabulary's line types).
    line_type: str
    # The facts cite may look for, by store key.
    facts: tuple[str, ...]


_FACTS = ("owner", "diameter", "status")

CITE_NETWORKS = {
    "gas": CiteNetwork(line_type="natural gas", facts=_FACTS),
    "oil": CiteNetwork(line_type="crude oil", facts=_FACTS),
    "refined": CiteNetwork(line_type="refined products", facts=_FACTS),
}


def cite_network(network: str | None) -> CiteNetwork | None:
    """The network's entry, or None: cite does not search it."""
    return CITE_NETWORKS.get(network or "")
