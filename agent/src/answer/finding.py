"""How a finding from cite reads: the agreed words, its sentence and its statement.

Here, under answer, because rendering and the grounding check show a finding the same
way the search flow does; the flow imports this, never the other way round.
"""

import calendar
import datetime as dt

from src.answer.render import Read, one_full_stop
from src.answer.schemas import Finding, Ref, Statement
from src.json_types import Json

# Agreed words (plan D13). Evals match them exactly.
FOUND = "Found, not in store"
IN_DOUBT = "Found, in doubt"
# Below cite's cut-off, or its reviewer was not sure: shown with its source, never proposed.
LEAD = "A lead, not a finding"
# Found again: store already holds it (as accepted, a candidate or rejected).
FOUND_IN_STORE = "Found, already in store as {status}"
IN_STORE_WORDS = {"accepted": "accepted", "candidate": "a candidate", "rejected": "rejected"}


def day_of(iso: str) -> str:
    day = dt.date.fromisoformat(iso[:10])
    return f"{day.day} {calendar.month_name[day.month]} {day.year}"


def reference(f: Finding) -> str:
    """Where it was found: the document, its date when it has one and is not already in
    the title, the printed page when known, and the source."""
    dated = f", {day_of(f.date)}" if f.date and f.date not in f.title else ""
    page = f", p. {f.page}" if f.page else ""
    return f"{f.title}{dated}{page} ({f.source})"


def finding_sentence(f: Finding, subject: str) -> str:
    if f.in_store:
        lead = FOUND_IN_STORE.format(status=IN_STORE_WORDS[f.in_store])
    elif f.lead:
        lead = LEAD
    else:
        lead = IN_DOUBT if f.flags else FOUND
    if f.attribute == "built":
        said = f"{subject}, {f.date_words}"
    else:
        said = f"{f.value} as the {f.attribute.replace('_', ' ')} of {subject}, {f.date_words}"
    return one_full_stop(f"{lead}: {said}. {reference(f)}. Confidence {f.confidence:.2f}.")


def finding_statement(record: Json, read: Read | None, names: dict[str, str]) -> Statement:
    """A finding as shown: code's sentence, the passage, and the section it is about."""
    finding = Finding.model_validate(record["finding"])
    subject = names.get(finding.section_id) or "the section"
    return Statement(
        kind="finding",
        text=finding_sentence(finding, subject),
        refs=[
            Ref(
                type="feature",
                id=finding.section_id,
                label=subject,
                source=reference(finding),
            )
        ],
        attribute={"built": "status"}.get(finding.attribute, finding.attribute),
        finding=finding,
    )
