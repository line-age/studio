"""Systematic alterations of real passages for the code-check layer (L0).

Each labeled passage in `data/passages.jsonl` yields altered items that every checker
must reject, and faithful OCR-style variants that every checker must accept. The rules
are deterministic, so a failure always names the same passage and alteration.
"""

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

PASSAGES = Path(__file__).parent / "data" / "passages.jsonl"


@dataclass
class Item:
    passage: dict
    kind: str
    quote: str
    claims: list[dict]
    accept: bool
    marker: str = ""  # a word the rejection reason should name
    altered_claims: list[dict] = field(default_factory=list)

    @property
    def id(self) -> str:
        return f"{self.passage['id']}:{self.kind}"


def load_passages() -> list[dict]:
    return [json.loads(line) for line in PASSAGES.read_text().splitlines() if line]


def items(passage: dict) -> list[Item]:
    return altered_quotes(passage) + altered_claims(passage) + faithful(passage)


def altered_quotes(p: dict) -> list[Item]:
    q, out = p["quote"], []
    m = re.search(r"\d+", q)
    if m:
        new = str(int(m.group()) + 6)
        out.append(
            _reject(p, "change_number", q[: m.start()] + new + q[m.end() :], new)
        )
    m = re.search(r"\b(is|was|will|are)\b ", q)
    if m:
        out.append(
            _reject(p, "insert_not", q[: m.end()] + "not " + q[m.end() :], "not")
        )
    words = q.split()
    inner = [i for i, w in enumerate(words[2:-2], 2) if w.isalpha() and len(w) >= 4]
    if inner:
        i = inner[len(inner) // 2]
        dropped = " ".join(words[:i] + words[i + 1 :])
        out.append(_reject(p, "drop_word", dropped, words[i].lower()))
    town = next((t for t in p["section"]["places"] if t in q), None)
    if town and p.get("towns"):
        other = p["towns"][0]
        out.append(
            _reject(p, "swap_town", q.replace(town, other, 1), other.split()[0].lower())
        )
    places = [t for t in p["section"]["places"] if t in q]
    if len(places) >= 2:
        a, b = places[:2]
        swapped = q.replace(a, "\0").replace(b, a).replace("\0", b)
        out.append(_reject(p, "reverse_endpoints", swapped, ""))
    return out


def altered_claims(p: dict) -> list[Item]:
    """A faithful quote with a value it does not state."""
    out = []
    for c in p["claims"]:
        wrong = None
        if c["attribute"] == "Size":
            wrong = {**c, "value": "16-in."}
        elif c["attribute"] == "Ownership":
            wrong = {**c, "value": "Shell Oil Co."}
        elif c["attribute"] == "YearConstructed":
            wrong = {**c, "value": str(int(c["value"]) - 2)}
        if wrong:
            item = Item(p, f"wrong_{c['attribute']}", p["quote"], [wrong], accept=False)
            item.altered_claims = [wrong]
            out.append(item)
    return out


def faithful(p: dict) -> list[Item]:
    q, out = p["quote"], []
    long_words = [w for w in re.findall(r"[A-Za-z]{8,}", q)]
    if long_words:
        w = long_words[0]
        slip = w[:-2] + ("l" if w[-2] != "l" else "i") + w[-1]
        out.append(Item(p, "ocr_slip", q.replace(w, slip, 1), p["claims"], accept=True))
        cut = len(w) // 2
        hyphen = q.replace(w, f"{w[:cut]}-\n{w[cut:]}", 1)
        out.append(Item(p, "line_break_hyphen", hyphen, p["claims"], accept=True))
    out.append(
        Item(p, "extra_whitespace", q.replace(" ", "  \n", 3), p["claims"], accept=True)
    )
    return out


def _reject(p: dict, kind: str, quote: str, marker: str) -> Item:
    return Item(p, kind, quote, p["claims"], accept=False, marker=marker)
