"""Judge layer (L2): the judge on labeled claim-and-passage pairs, fed as the agent feeds it.

Each pair in `data/judge.jsonl` names a real page, a quote, a section, a claim and the
label a person decided. The verifier runs first, exactly as in `propose_claim`; a pair
it rejects never reaches the judge. A leak is any verdict other than `does_not_support`
on a pair labeled `does_not_support`: `supports` and `unclear` both let a claim through.
"""

import json
from collections import Counter
from pathlib import Path

from langchain_core.runnables import Runnable
from pydantic import BaseModel

from src.cite import verifier
from src.cite.judge import review
from src.cite.schemas import ClaimIn
from src.cite.settings import load_vocab
from src.cite.terms import load_section, search_terms

PAIRS = Path(__file__).parent / "data" / "judge.jsonl"


class JudgeReport(BaseModel):
    accuracy: float | None
    unclear_rate: float | None
    confusion: dict[str, dict[str, int]]
    supports_leaks: list[str]
    unclear_leaks: list[str]
    verifier_rejected: list[str]
    errors: list[str]
    inconsistent: list[str]  # pairs whose verdict changed between repeats
    usage: dict[str, dict[str, int]]

    @property
    def passed(self) -> bool:
        return not self.supports_leaks and not self.unclear_leaks


def load_pairs(path: Path = PAIRS) -> list[dict]:
    return [json.loads(line) for line in path.read_text().splitlines() if line]


def evaluate_judge(
    judge: Runnable,
    source,
    pairs: list[dict] | None = None,
    repeat: int = 1,
) -> JudgeReport:
    vocab = load_vocab()
    confusion: dict[str, Counter] = {}
    leaks = {"supports": set(), "unclear": set()}
    rejected, errors, inconsistent = [], [], []
    usage: dict[str, Counter] = {}
    for pair in pairs if pairs is not None else load_pairs():
        page = source.get(pair["url"])
        section = load_section(pair["section"], vocab)
        terms = search_terms(section, vocab)
        try:
            checked = verifier.check(
                page, pair["quote"], [ClaimIn(**pair["claim"])], terms, vocab
            )
        except verifier.Rejected:
            rejected.append(pair["id"])
            continue
        if not checked.accepted:
            rejected.append(pair["id"])
            continue
        verdicts = set()
        for _ in range(repeat):
            try:
                verdict, used = review(
                    judge,
                    section,
                    checked.accepted[0],
                    checked,
                    page.date.isoformat() if page.date else None,
                    terms.map_year,
                )
            except Exception:  # noqa: BLE001 -- an unreachable judge is an infrastructure error, not a verdict
                errors.append(pair["id"])
                break
            for model, u in used.items():
                tokens = usage.setdefault(model, Counter())
                for key in ("input_tokens", "output_tokens"):
                    tokens[key] += u.get(key, 0)
            verdicts.add(verdict.verdict)
            confusion.setdefault(pair["label"], Counter())[verdict.verdict] += 1
            if pair["label"] == "does_not_support" and verdict.verdict in leaks:
                leaks[verdict.verdict].add(pair["id"])
        if len(verdicts) > 1:
            inconsistent.append(pair["id"])
    total = sum(sum(c.values()) for c in confusion.values())
    correct = sum(c[label] for label, c in confusion.items())
    unclear = sum(c["unclear"] for c in confusion.values())
    return JudgeReport(
        accuracy=correct / total if total else None,
        unclear_rate=unclear / total if total else None,
        confusion={label: dict(c) for label, c in confusion.items()},
        supports_leaks=sorted(leaks["supports"]),
        unclear_leaks=sorted(leaks["unclear"]),
        verifier_rejected=rejected,
        errors=errors,
        inconsistent=inconsistent,
        usage={model: dict(tokens) for model, tokens in usage.items()},
    )
