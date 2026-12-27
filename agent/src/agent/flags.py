"""Flags: what code noticed in a turn and could not handle, kept so a person can see
where the Agent struggles. A flag never changes an answer, and no model writes one.

A flag is a kind and a fixed code, with the turn's ids and a few counts. It never holds
the person's words, a quote, a value read from store or a name: only codes and ids.

    blocked          a draft the grounding check sent back (code: which check)
    not_implemented  a fixed line for something the Agent cannot do yet (code: topic)
    refusal          a fixed refusal (code: unrelated, background)
    failure          a fixed failure line (code: check_failed, store_unreachable, ...)
    search_refused   a search request code turned away (code: cite's line)
    search_ended     a search that ended without a finding (code: lost, failed, ...)
    cite_attempt     a claim cite tried and dropped (code: its stage; the page's site)
    source           a value shown without its source's number (code: unclear; how many)

The node a turn ends with gathers them (record_flags.py) and writes each to the local log and,
when the run is traced, onto it as tags. `flags_report` counts the log.
"""

import json
import logging
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from src.answer.render import fixed_lines
from src.answer.schemas import NETWORKS, Answer
from src.clients.store_client import objects_in
from src.flows.cite_flow import CITE_LINES
from src.json_types import Json

log = logging.getLogger(__name__)

# What a grounding, render or prose failure is, by its words. The messages are fixed
# sentences written by code (grounding.py, render.py, prose.py, generate/), and
# tests/unit/test_flags.py checks that every one of them has a code here. Each code is
# found by any of its patterns; the first code that matches wins, so a narrow one comes
# before a wide one.
_BLOCKED: tuple[tuple[str, tuple[str, ...]], ...] = (
    (
        "question_refused",
        (
            "no message to answer",
            "not one Studio sends",
            "the question has no words",
            r"is longer than \d+ characters",
            "names no network store has",
            "things attached, over",
        ),
    ),
    ("says_studio_cannot", ("never say it cannot",)),
    ("no_shape", ("no answer in the required shape",)),
    ("check_error", ("could not be checked",)),
    ("cut_off", ("cut off at the output limit",)),
    ("run_failed", ("^the run failed",)),
    ("not_alone", ("must be the whole answer",)),
    ("overclaim", ("goes beyond what was read", "drawn touching do not prove")),
    ("system_word", ("is a word of the system",)),
    ("towns_not_today", ("today's",)),
    ("length_not_as_drawn", ('is "as drawn"',)),
    (
        "number_not_read",
        (
            "the (number|size) .* is in nothing that was read",
            "a number in (your own )?words",
        ),
    ),
    ("only_asked", ("only in the person's question",)),
    ("value_of_another", ("was read of something else",)),
    ("value_as_another_fact", ("was read as the",)),
    ("quote_not_read", ("a quotation",)),
    ("code_not_read", ("the code .* is in nothing that was read",)),
    ("id_in_text", ("an id written in the text",)),
    ("name_not_read", ("is in nothing that was read", "a name or capitalised word")),
    ("proposal_as_fact", ("is only proposed", "is a proposal; say so")),
    ("rejected_as_fact", ("was rejected",)),
    ("unknown_but_held", ("it is not unknown", "store (does|already) hold")),
    ("other_claims_left_out", (r"other .* claim\(s\)",)),
    ("neighbour_claim", ("is a claim of a section around it",)),
    ("rewrote_code_text", ("unchanged", "was changed")),
    ("edit_offer", ("an edit", "Edit form", "is not a value of")),
    ("citation_request", ("citation request", "citations are asked")),
    ("topic_missing", ("needs one of its topics",)),
    ("traced", ("traced",)),
    (
        "slot",
        (
            "slot",
            "used for two things",
            "must name the claim",
            "no claim in refs is about",
            "holds W handles",
            "states a value through",
            "names the feature it read",
        ),
    ),
    ("bad_handle", ("handle",)),
    ("not_read", ("not read (from store )?in this run",)),
    (
        "render_value",
        (
            "has no value",
            "cannot be put into words",
            "has no citation",
            "citation has no",
            "no sentence of its own",
            "needs its text",
        ),
    ),
)
BLOCKED_CODES = tuple((code, re.compile("|".join(patterns))) for code, patterns in _BLOCKED)

# Fixed lines by their words, for the kinds a flag is raised for.
_LINE_CODES = {
    text: key for network in (*NETWORKS, None) for key, text in fixed_lines(network).items()
}
_FLAGGED_KINDS = ("not_implemented", "refusal", "failure")


def _template(line: str) -> re.Pattern[str]:
    parts = re.split(r"\{[a-z_]*\}", line)
    return re.compile("^" + ".+".join(re.escape(p) for p in parts) + "$", re.DOTALL)


# cite's lines that turn a search request away, by their words (some take a value).
_REFUSED = (
    "not_implemented",
    "which_fact",
    "one_section",
    "no_edition",
    "not_given",
    "busy",
    "nothing_missing",
    "already_searched",
    "nothing_to_search_by",
    "search_off",
    "not_connected",
)
_REFUSED_LINES = tuple((_template(CITE_LINES[key]), key) for key in _REFUSED)


def blocked_code(problem: str) -> str:
    """The code of one grounding failure, by its words; "other" for a sentence the
    table does not know yet (the report shows those, so the table can grow)."""
    for code, pattern in BLOCKED_CODES:
        if pattern.search(problem):
            return code
    return "other"


def flag(kind: str, code: str, **detail: Any) -> Json:
    return {"kind": kind, "code": code, **detail}


def of_blocked(blocked: list[list[str]]) -> list[Json]:
    """One flag per check that failed, per draft sent back. The draft itself (the
    "draft: " line the state keeps for traces) is never part of a flag."""
    out: list[Json] = []
    for attempt, problems in enumerate(blocked, 1):
        codes = dict.fromkeys(blocked_code(p) for p in problems if not p.startswith("draft: "))
        out += [flag("blocked", code, attempt=attempt) for code in codes]
    return out


def of_answer(answer: Json | None) -> list[Json]:
    """Flags for what the answer says the Agent could not do."""
    if not answer:
        return []
    out: list[Json] = []
    for statement in Answer.model_validate(answer).statements:
        if statement.kind in _FLAGGED_KINDS:
            key = _LINE_CODES.get(statement.text, "other")
            out.append(flag(statement.kind, key.removeprefix(f"{statement.kind}_")))
        elif statement.kind == "citation_request":
            code = next((k for p, k in _REFUSED_LINES if p.match(statement.text)), None)
            if code is not None:
                out.append(flag("search_refused", code))
    return out


def of_search(
    result: Json | None, error: str | None, *, lost: bool = False, found: int = 0
) -> list[Json]:
    """Flags for a search that has ended: how it ended when nothing was found, and
    every claim cite tried and dropped, by stage and the site of its page."""
    if lost:
        return [flag("search_ended", "lost")]
    if result is None:
        # A short kind (stopped, timed_out, no_access, busy) is the code; a sentence
        # ("cite failed (KeyError)") is counted as failed.
        code = error if error and re.fullmatch(r"[a-z_]+", error) else "failed"
        return [flag("search_ended", code)]
    out = [
        flag(
            "cite_attempt",
            str(a.get("stage") or "other"),
            site=urlparse(str(a.get("url") or "")).hostname,
        )
        for a in objects_in(result, "attempts")
    ]
    if result.get("status") != "ok":
        out.append(flag("search_ended", f"cite_{result.get('status')}"))
    elif not found:
        out.append(flag("search_ended", "nothing_found"))
    return out


def tag_run(flags: list[Json]) -> None:
    """Put the flags on the run LangSmith is tracing, if one is: as tags to filter by
    (flag:not_implemented:tracer) and as metadata. Nothing when tracing is off."""
    from langsmith.run_helpers import get_current_run_tree

    run = get_current_run_tree()
    if run is None or not flags:
        return
    run.add_tags(sorted({f"flag:{f['kind']}:{f['code']}" for f in flags}))
    run.add_metadata({"flags": flags})


def write(path: Path | None, flags: list[Json], **ids: Any) -> None:
    """Append each flag to the log, one JSON line each, with the time and the turn's
    ids. A log that cannot be written never stops an answer."""
    if path is None or not flags:
        return
    at = datetime.now(UTC).isoformat(timespec="seconds")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as out:
            for f in flags:
                out.write(json.dumps({"at": at, **ids, **f}, ensure_ascii=False) + "\n")
    except OSError as error:
        log.warning("flags not written: %s", type(error).__name__)
