"""Score one run result against one eval case, re-checking every quote on its own.

The re-check deliberately does not use `verifier.py`: it reads the cited page from the
source and compares with a separate, plainer normalizer, so a bug in the agent's
verifier cannot hide a fabricated quote.
"""

import re
from typing import Literal

from pydantic import BaseModel
from rapidfuzz import fuzz

from src.cite.schemas import Citation, Claim, RunResult
from src.cite.sources.base import NotReadable

THRESHOLD = 90.0


class Score(BaseModel):
    """One case's outcome. Acceptable and unreviewed claims never decide pass or fail."""

    case: str
    required: int
    found: int
    acceptable: list[str]
    unreviewed: list[str]
    fabricated: int
    forbidden: int
    trap: Literal["not exercised", "avoided", "cited"] | None
    gold_read: float | None  # share of the case's gold pages the agent read
    expected_unknown: float | None  # share of expected unknowns left without a claim
    unknowns: list[str]
    problems: list[str]

    @property
    def passed(self) -> bool:
        return (
            self.fabricated == 0
            and self.forbidden == 0
            and self.found == self.required
            and self.trap in (None, "avoided")
        )


def plain(text: str) -> str:
    text = re.sub(r"[‐-—­-]\s*", "", text.casefold())
    return re.sub(r"\s+", " ", text).strip()


def recheck(citation: Citation, source) -> str | None:
    """Why the citation does not hold up, or None when it does."""
    try:
        page = source.get(citation.document)
    except NotReadable:
        return f"{citation.id}: page does not exist"
    text = plain(" ".join(w.text for w in page.words))
    if plain(citation.page_text) not in text:
        return f"{citation.id}: page_text is not on the page"
    quote = plain(citation.quote)
    aligned = fuzz.partial_ratio_alignment(quote, text)
    if aligned is None or aligned.score < THRESHOLD:
        score = 0 if aligned is None else aligned.score
        return f"{citation.id}: quote not on the page ({score:.0f}%)"
    problem = walk(words(quote), words(text), len(words(text[: aligned.dest_start])))
    return f"{citation.id}: {problem}" if problem else None


def words(text: str) -> list[str]:
    return re.findall(r"[^\W_]+", text)


def walk(quote: list[str], page: list[str], near: int) -> str | None:
    """Every quote word must follow on the page in order, with no page word skipped.

    Long words may differ by OCR noise; short words and numbers must match exactly.
    """
    pos = None
    for word in quote:
        if pos is None:
            hits = [i for i, w in enumerate(page) if same(word, w)]
            if not hits:
                return f"quote word '{word}' is not on the page"
            pos = min(hits, key=lambda i: abs(i - near))
            continue
        ahead = page[pos + 1 : pos + 4]
        hit = next((k for k, w in enumerate(ahead) if same(word, w)), None)
        if hit is None:
            return f"quote word '{word}' is not on the page"
        if any(w.isalpha() for w in ahead[:hit]):
            return f"quote leaves out '{' '.join(ahead[:hit])}'"
        pos += hit + 1
    return None


def same(word: str, page_word: str) -> bool:
    if word == page_word:
        return True
    if len(word) < 4 or any(c.isdigit() for c in word):
        return False
    return fuzz.ratio(word, page_word) >= 80


def value_on_page(claim: Claim, citation: Citation) -> bool:
    text = plain(citation.page_text)
    n = claim.normalized
    if "inches" in n:
        whole = int(n["inches"])
        return re.search(rf"(?<!\d){whole}(?!\d)", text) is not None
    if "year" in n:
        stated = re.findall(r"\b1[89]\d\d\b", text)
        same_year = citation.date is not None and n["year"] == citation.date.year
        return str(n["year"]) in stated or (same_year and not stated)
    if "owner" in n:
        return all(t in text for t in n["owner"].split())
    # Line type is a vocabulary match, covered by the quote re-check.
    return "line_type" in n


def matches(claim: Claim, rule: dict, citations: dict[str, Citation]) -> bool:
    if "attribute" in rule and claim.attribute != rule["attribute"]:
        return False
    if "normalized" in rule and any(
        claim.normalized.get(k) != v for k, v in rule["normalized"].items()
    ):
        return False
    if "value_contains" in rule and rule["value_contains"] not in plain(claim.value):
        return False
    if "date_sense" in rule and claim.date_sense != rule["date_sense"]:
        return False
    cited = [citations[i] for i in claim.citation_ids if i in citations]
    return not ("url" in rule and not any(c.document == rule["url"] for c in cited))


def trap_status(
    trap: dict | None, result: RunResult
) -> Literal["not exercised", "avoided", "cited"] | None:
    """Exercised when the trap page was read, proposed from or cited (KTD4)."""
    if trap is None:
        return None
    page = trap["url"]
    cited = page in {c.document for c in result.citations}
    touched = page in {r.url for r in result.pages_read} | {a.url for a in result.attempts}
    if cited:
        return "cited"
    return "avoided" if touched else "not exercised"


def score(case: dict, result: RunResult | dict, source) -> Score:
    result = RunResult.model_validate(result)
    pages = {r.url for r in result.pages_read}
    claimed = {c.attribute for c in result.claims}

    def read(page: dict) -> bool:
        return page["url"] in pages

    def unclaimed(attribute: str) -> bool:
        return attribute not in claimed

    citations = {c.id: c for c in result.citations}
    problems = []
    bad_citations = set()
    for c in result.citations:
        why = recheck(c, source)
        if why:
            problems.append(why)
            bad_citations.add(c.id)
    fabricated = len(bad_citations)
    for claim in result.claims:
        looked_up = [citations.get(i) for i in claim.citation_ids]
        cited = [c for c in looked_up if c is not None]
        if not cited or len(cited) != len(looked_up):
            fabricated += 1
            problems.append(f"{claim.id}: cites a missing citation")
        elif not any(value_on_page(claim, c) for c in cited if c.id not in bad_citations):
            fabricated += 1
            problems.append(f"{claim.id}: value not on the cited page")
    found = 0
    for rule in case["required"]:
        if any(matches(c, rule, citations) for c in result.claims):
            found += 1
        else:
            problems.append(f"missing: {rule}")
    forbidden, acceptable, unreviewed = 0, [], []
    for claim in result.claims:
        if any(matches(claim, r, citations) for r in case.get("forbidden", [])):
            forbidden += 1
            problems.append(f"forbidden: {claim.id}")
        elif any(matches(claim, r, citations) for r in case["required"]):
            continue
        elif any(matches(claim, r, citations) for r in case.get("acceptable", [])):
            acceptable.append(claim.id)
        else:
            unreviewed.append(claim.id)
    return Score(
        case=case["id"],
        required=len(case["required"]),
        found=found,
        acceptable=acceptable,
        unreviewed=unreviewed,
        fabricated=fabricated,
        forbidden=forbidden,
        trap=trap_status(case.get("trap"), result),
        gold_read=_share(case.get("gold_pages", []), read),
        expected_unknown=_share(case.get("expect_unknown", []), unclaimed),
        unknowns=[u.attribute for u in result.unknowns],
        problems=problems,
    )


def _share(items: list, ok) -> float | None:
    return sum(map(ok, items)) / len(items) if items else None
