"""The judge: does this quote state this value about this section?

Runs inside `tools.propose_claim` on every claim that passed the verifier, so a
rejection reaches the agent while it can still look for the right passage. The judge
eval (`evals/judge_eval.py`) calls `review` too, so it measures the same input.
"""

from typing import Any

from langchain_core.callbacks import UsageMetadataCallbackHandler
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_core.messages.ai import UsageMetadata
from langchain_core.runnables import Runnable

from src.cite import prompts
from src.cite.schemas import JudgeVerdict, Section
from src.cite.verifier import ClaimCheck, Verification
from src.json_types import Json


def review(
    judge: Runnable[Any, Any],
    section: Section,
    check: ClaimCheck,
    checked: Verification,
    issue_date: str | None,
    map_year: int,
) -> tuple[JudgeVerdict, dict[str, UsageMetadata]]:
    """The verdict on one verified claim and the token usage by model name."""
    claim = check.claim
    usage = UsageMetadataCallbackHandler()
    verdict: Any = judge.invoke(
        [
            SystemMessage(prompts.JUDGE),
            HumanMessage(
                prompts.judge_input(
                    section,
                    claim.attribute,
                    claim.value,
                    checked.match.page_text,
                    checked.context,
                    issue_date or "not known",
                    checks_note(check.normalized, checked, map_year),
                )
            ),
        ],
        config={"callbacks": [usage], "run_name": "judge"},
    )
    if not isinstance(verdict, JudgeVerdict):  # a judge that answers in JSON
        verdict = JudgeVerdict.model_validate(verdict)
    return verdict, usage.usage_metadata


def checks_note(normalized: Json, checked: Verification, map_year: int) -> str:
    where = checked.place_found_in or "nowhere (location unconfirmed)"
    note = f"date sense {checked.date_sense}; section places found in {where}"
    if "basis" in normalized:
        note += f"; year taken from the {normalized['basis'].replace('_', ' ')}"
    return f"{note}; map year {map_year}"
