"""Searching our sources with cite, from the chat: everything but the graph's wiring.

- The guard (plan D8): a search request is checked by code before cite is asked. Every
  place, year and turned-down value must be in the person's words, in what store holds
  or in an earlier finding. One section, attributes cite can look for, a printing to
  search from.
- What cite found becomes statements written here, by code: a finding (with its passage,
  for the card), what was searched and not found, sources that disagree, cite failing.
  The model never writes a finding's words; it can only name an earlier one by handle.
- The thread keeps what cite found (`cite` in the graph's state) until "Clear chat", so
  a finding can be shown again or proposed later. The model is told of it in a block
  code writes ("Cite so far"), never through old messages.
"""

import datetime as dt
import json
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from src.answer.finding import (
    IN_STORE_WORDS,
    day_of,
    finding_sentence,
    finding_statement,
    reference,
)
from src.answer.render import Read, one_full_stop, value_words
from src.answer.schemas import (
    DraftStatement,
    Finding,
    FindingCheck,
    FindingFlag,
    JournalPage,
    JournalQuery,
    JournalSnippet,
    JournalsSearched,
    Ref,
    SearchChange,
    Statement,
)
from src.clients.store_client import object_in, objects_in
from src.clients.value_rules import RULES, found_value
from src.flows.cite_input import CiteAsk, finding_word, from_cite, years_in
from src.flows.cite_networks import cite_network, facts_named, said_list, searchable
from src.flows.cite_result import CiteClaim, CiteResult, CiteSearchStep
from src.json_types import Json
from src.worked_out.context import route_lines
from src.worked_out.places import towns_along

# Each check behind the confidence, as a person reads it.
CHECK_WORDS = {
    "quote_on_page": "The quote is on the page, word for word",
    "company_near": "The company is named in the passage",
    "town_near": "A town of the section is named in the passage",
    "date_fits": "The date fits the years searched",
    "second_source": "A second source says the same",
}
# Why pages could not be read, by whether their site did not answer.
NOT_READ = {
    False: "a source refused or that holds no text",
    True: "whose site did not answer; another try may open them",
}
CITE_LINES = {
    "ask_places": (
        "Which towns does it run between or through? I search the journals by place names. "
        "Say them, or say to search without them."
    ),
    "not_implemented": ("I cannot look for the {what} yet. I can look for {facts}."),
    "no_fact": "There is no fact to search for. Add one on the card.",
    "not_on_offer": "The card holds a fact I cannot search for. Ask again.",
    "bad_years": "The years are not a span I can search, so nothing was searched.",
    "which_fact": "Which fact should I search for? I can look for {facts}.",
    "one_section": "I search for one section at a time. Attach one section and ask again.",
    # Draft, for the owner's review (plan 2026-12-06-003, phase 1).
    "network_not_searched": (
        "I cannot search our sources for this network yet. Nothing was searched."
    ),
    "no_edition": (
        "I cannot search for this section: no map printing in store shows it, so there is "
        "no year to search from."
    ),
    "not_given": (
        "I search only with places, years and values you gave, store holds or an earlier "
        "finding shows. {what} is none of these."
    ),
    "busy": (
        "Another search has not finished, so this one was not started. Press Search again in "
        "a few minutes."
    ),
    "nothing_missing": (
        "Its owner, diameter and when it was built are all known already. Name one to "
        "search for it again."
    ),
    "already_searched": "That search has run already. Ask again to search again.",
    "nothing_to_search_by": (
        "Store holds no name for this section, so without towns there is nothing to search "
        "by. Which towns does it run between or through?"
    ),
    "failed": "The search could not finish. Nothing was found and nothing was written.",
    "failed_no_access": (
        "The search could not run: its model refused the key, or the account has no credit "
        "left. Searching again will not help: tell whoever runs the Agent. Nothing was "
        "found and nothing was written."
    ),
    "failed_timed_out": (
        "The search's model took too long to answer. Nothing was found and nothing was "
        "written; search again in a minute."
    ),
    "failed_busy": (
        "The search's model is busy right now. Nothing was found and nothing was written; "
        "search again in a minute."
    ),
    "failed_pages_unavailable": (
        "The pages our journals listed could not be opened: the site that holds them did not "
        "answer. Nothing was found and nothing was written; search again in a minute."
    ),
    "search_off": "Searching is turned off on this Agent, so nothing was searched.",
    # Drafts, for the owner's review (2026-12-27): not_connected to journals_none_opened.
    "not_connected": "Our journals are not connected, so nothing was searched.",
    "journals_unreachable": (
        "Our journals could not be reached. Nothing was searched and nothing was changed."
    ),
    "journals_no_page": "No page in our journals mentions its name or towns for {years}.",
    "journals_no_years": "Our journals hold nothing about a line for {years}.",
    "journals_weak": (
        "Only a town's name alone found these pages, so most will be about something else."
    ),
    "journals_no_fact": (
        "{pages} listed from our journals {mention} {matched} for {years}, but {none} the {what}."
    ),
    "journals_some_opened": (
        "{pages} listed from our journals mention {matched} for {years}. {opened} of them "
        "{was} opened, and {none} the {what}."
    ),
    "journals_none_opened": (
        "{pages} listed from our journals {mention} {matched} for {years}, but "
        "{none} opened, so the {what} was not looked for on {them}."
    ),
    "invalid": "cite could not search this section. Nothing was written.",
    "lost": "The search was lost, so nothing came back. Ask again.",
    "propose_words": (
        "To propose a finding, press Propose on it. I do not write to store from words."
    ),
    "not_found_finding": "That finding is no longer in this chat. Ask for it again.",
    "not_proposable": "This finding cannot be proposed: {why}",
    "already_in_store": (
        "Store already holds {value} as the {what} of {subject} ({status}), so it was not "
        "proposed again."
    ),
    "proposed": (
        "Proposed {value} as the {what} of {subject}, cited to {reference}. It waits for a "
        "person's decision."
    ),
    "not_its_pipeline": (
        "Only the owner can be proposed for a pipeline, and only for the pipeline the "
        "section is confirmed part of. Nothing was written."
    ),
    "store_write_failed": "Store did not take the proposal, so nothing was written.",
}
OUR_JOURNALS = "Our journals"
_SPACE = re.compile(r"\s+")
# The person saying, in so many words, to search with no towns.
_WITHOUT_TOWNS = re.compile(
    r"\bwithout (?:any |the )?(?:towns?|places?|place names)\b", re.IGNORECASE
)


def _fold(text: str) -> str:
    return _SPACE.sub(" ", text.casefold()).strip()


# The guard -------------------------------------------------------------------------------


@dataclass
class Refused:
    """A request code turned away, with the line that says why."""

    line: str
    kind: str = "citation_request"


@dataclass
class AskForPlaces:
    """A request held until the person gives towns (or says to search without)."""

    section_id: str
    attributes: list[str]
    left_out: list[str] = field(default_factory=list)


def check_request(
    drafts: list[DraftStatement],
    resolved: list[Statement],
    read: Read,
    words: list[str],
    findings: dict[str, Json],
    runs: list[Json] | None = None,
    gaps: Callable[[str], list[str]] | None = None,
    pending: Json | None = None,
) -> CiteAsk | Refused | AskForPlaces:
    """The model's citation_request statements, checked by code. `words` are the
    person's own messages in this thread, `findings` what cite found earlier, `runs` the
    earlier searches: a steering message keeps the towns and turned-down values of the
    last search of the same section unless it gives new towns."""
    sections = list(
        dict.fromkeys(r.id for s in resolved for r in s.refs if r.type == "feature" and r.id)
    )
    if len(sections) != 1:
        return Refused(CITE_LINES["one_section"])
    # Searched only as its network's entry says; a network with none is not searched.
    feature = read.features.get(sections[0])
    network = cite_network(feature.get("network") if feature else None)
    if feature is None or network is None:
        return Refused(CITE_LINES["network_not_searched"])
    attributes = list(dict.fromkeys(d.attribute for d in drafts if d.attribute))
    said_facts = facts_named(words[-1], feature.get("network")) if words else []
    # Asked about a fact outside the default ones ("who operated it"): never searched as
    # something else instead.
    beyond = [a for a in said_facts if a not in network.facts]
    if not attributes or (beyond and not set(attributes) & set(said_facts)):
        attributes = said_facts or attributes
    # No attribute named in the person's words, and no earlier search or question for
    # towns being steered: search for what the section is missing, never a guess
    # (2026-11-23). The model's attribute is trusted alone only outside the default ones:
    # those it has drafted when none was named.
    named = bool(said_facts) or any(a not in network.facts for a in attributes)
    steering = any(r["section_id"] == sections[0] for r in runs or []) or (
        bool(pending) and pending.get("section_id") == sections[0]
    )
    if gaps is not None and not named and not steering:
        attributes = gaps(sections[0])
        if not attributes:
            return Refused(CITE_LINES["nothing_missing"])
    if not attributes and steering:
        held = pending if pending and pending.get("section_id") == sections[0] else None
        attributes = list(held["attributes"]) if held else gaps(sections[0]) if gaps else []
        if not attributes and gaps is not None:
            return Refused(CITE_LINES["nothing_missing"])
    can = searchable(feature.get("network"))
    if not attributes:
        return Refused(CITE_LINES["which_fact"].format(facts=said_list(can)))
    left_out = [a for a in attributes if a not in can]
    attributes = [a for a in attributes if a in can]
    if not attributes:
        return Refused(cannot_look(left_out, feature.get("network")))
    said = _fold(" ".join(words))
    found_values = {_fold(str(f["finding"]["value"])) for f in findings.values()}
    found_years = {y for f in findings.values() for y in years_in(f["finding"].get("date") or "")}
    store_values = {
        _fold(value_words(c))
        for c in read.claims.values()
        if c.get("value_text") or c.get("value_num") is not None
    }
    store_years = {
        y
        for item in [*read.worked.values(), *read.leads.values()]
        for y in years_in(item.get("text", ""))
    }
    places = list(dict.fromkeys(p.strip() for d in drafts for p in d.places if p.strip()))
    earlier = [r for r in runs or [] if r["section_id"] == sections[0]]
    if not places and earlier and not any(d.without_places for d in drafts):
        places = list(earlier[-1].get("places") or [])
    searched: list[str] = [p for r in earlier for p in r.get("places", [])]
    searched_by = {_fold(p) for p in searched}
    for place in places:
        if _fold(place) not in said and _fold(place) not in searched_by:
            return Refused(CITE_LINES["not_given"].format(what=f"The place {place}"))
    years = sorted({y for d in drafts for y in d.years})
    # An earlier search's years came from the person or from store's printings.
    run_years = {y for r in runs or [] for y in range(*_span(r.get("years")))}
    for year in years:
        if str(year) not in said and year not in store_years | found_years | run_years:
            return Refused(CITE_LINES["not_given"].format(what=f"The year {year}"))
    ruled: list[tuple[str, str]] = []
    for d in drafts:
        for value in d.ruled_out:
            v = _fold(value)
            if v not in said and v not in found_values | store_values:
                return Refused(CITE_LINES["not_given"].format(what=f"The value {value}"))
            if d.attribute is not None:  # a value turned down is for one fact
                ruled.append((d.attribute, value.strip()))
    if earlier:
        pairs: Any = earlier[-1].get("ruled_out")  # [attribute, value] pairs, as kept
        kept: list[tuple[str, str]] = [(a, v) for a, v in pairs or ()]
        ruled = list(dict.fromkeys([*kept, *ruled]))
    without = any(d.without_places for d in drafts) or bool(_WITHOUT_TOWNS.search(words[-1]))
    from_line = bool(
        earlier
        and places == list(earlier[-1].get("places") or [])
        and earlier[-1].get("from_line")
        and not any(_fold(p) in said for p in places)
    )
    if not places and not without:
        # No towns named: the towns along the traced line, worked out by code. Only when
        # none is near it does the person get asked.
        places = towns_along(route_lines(feature))
        if not places:
            return AskForPlaces(sections[0], attributes, left_out)
        from_line = True
    if without and "without" not in said:
        return Refused(CITE_LINES["not_given"].format(what="Searching without towns"))
    window = (years[0], years[-1]) if years else None
    return CiteAsk(sections[0], attributes, places, window, ruled, from_line, left_out)


def changed(job: Json, change: SearchChange) -> Json | str:
    """The offer's search with what the person changed on its card, or the line saying why
    it cannot run. The offer says which facts can be searched for (`searchable`)."""
    out = dict(job)
    if change.attributes is not None:
        attributes = list(dict.fromkeys(change.attributes))
        can = job.get("searchable") or job["attributes"]
        if not attributes:
            return CITE_LINES["no_fact"]
        if any(a not in can for a in attributes):
            return CITE_LINES["not_on_offer"]
        out["attributes"] = attributes
    if change.years is not None:
        if change.years and (
            len(change.years) != 2 or not 1800 <= change.years[0] <= change.years[1] <= 2100
        ):
            return CITE_LINES["bad_years"]
        out["years"] = change.years or None
        out["no_years"] = not change.years
    if change.places is not None:
        places = list(dict.fromkeys(p.strip() for p in change.places if p.strip()))
        out["from_line"] = bool(job.get("from_line")) and set(places) <= set(job["places"])
        out["places"] = places
    return out


def _span(years: list[int] | None) -> tuple[int, int]:
    return (years[0], years[-1] + 1) if years else (0, 0)


# The words -------------------------------------------------------------------------------


def _years(window: tuple[int, int] | list[int] | None) -> str:
    if not window:
        return "the years nearest the first map that shows it"
    start, end = window
    return str(start) if start == end else f"{start} to {end}"


def cannot_look(attributes: list[str], network: str | None) -> str:
    what = " or the ".join(a.replace("_", " ") for a in attributes)
    return CITE_LINES["not_implemented"].format(what=what, facts=said_list(searchable(network)))


def offer_line(attributes: list[str]) -> str:
    """The search card's title: "Search our sources for the owner, the diameter and
    when it was built"."""
    return f"Search our sources for {said_list(attributes)}"


def failed_line(kind: str | None) -> str:
    """The line for a search that could not finish, by what failed
    (`src/clients/model_errors.py`); today's line for anything else."""
    return CITE_LINES.get(f"failed_{kind}", CITE_LINES["failed"]) if kind else CITE_LINES["failed"]


def starting_line(ask: CiteAsk, subject: str) -> str:
    """Said between the press and the search starting; `looking_line` once it has."""
    what = " and the ".join(_what(a) for a in ask.attributes)
    return f"Starting the search for the {what} of {subject}."


def looking_line(ask: CiteAsk, subject: str) -> str:
    what = " and the ".join(_what(a) for a in ask.attributes)
    if ask.from_line:
        places = (
            f", by the towns along its line ({', '.join(ask.places)}; name others to change them)"
        )
    else:
        places = f", by {', '.join(ask.places)}" if ask.places else ", with no towns"
    return f"Searching our journals for the {what} of {subject}{places}, for {_years(ask.years)}."


def _what(attribute: str) -> str:
    return "build date" if attribute == "status" else attribute.replace("_", " ")


DATE_WORDS = {
    "laying": "being laid in {year}",
    "completed": "completed in {year}",
    "in_operation": "in operation in {year}",
    "by": "built by {year}",
}


def _date_words(claim: CiteClaim, printed: dt.date | None) -> str:
    if claim.attribute == "YearConstructed":
        year = claim.normalized.get("year") or claim.value
        return DATE_WORDS[claim.date_sense].format(year=year)
    return f"as of {day_of(printed.isoformat())}" if printed else "in an undated document"


def _not_proposable(claim: CiteClaim, printed: dt.date | None, cutoff: float | None) -> str | None:
    """Why Propose is not offered, or None when it is."""
    if claim.kind == "lead":
        if "other_line" in claim.flags:
            return claim.flag_reasons["other_line"]
        if "judge_unclear" in claim.flags:
            return "the reviewer was not sure the passage is about this section"
        below = f" ({cutoff:.2f})" if cutoff is not None else ""
        return f"its confidence, {claim.confidence:.2f}, is below what a finding needs{below}"
    if claim.attribute == "YearConstructed" and claim.date_sense == "by":
        return "the passage says only that the line was there by that year, not when it was built"
    if claim.attribute != "YearConstructed" and printed is None:
        return "the document has no date, so there is no date to record it as of"
    return None


def findings_of(result: CiteResult, section_id: str, next_handle: int) -> list[Json]:
    """Each claim cite verified, as a finding record kept in the thread: the contract's
    Finding and what Propose needs besides (normalized value, date sense)."""
    citations = {c.id: c for c in result.citations}
    given = set(result.section.places_given if result.section else [])
    out: list[Json] = []
    for claim in result.claims:
        store_key = from_cite(claim.attribute)
        if store_key is None:
            continue
        page = citations.get(claim.citation_ids[0])
        if page is None:
            continue
        why_not = _not_proposable(claim, page.date, result.cutoff)
        finding = Finding(
            handle=f"F{next_handle + len(out)}",
            section_id=section_id,
            attribute=finding_word(store_key),
            value=claim.value,
            date_words=_date_words(claim, page.date),
            quote=page.page_text,
            source=OUR_JOURNALS if page.in_journals else page.source_name,
            title=page.title,
            page=page.printed_page,
            date=page.date.isoformat() if page.date else None,
            url=page.url,
            confidence=claim.confidence,
            checks=[
                FindingCheck(label=CHECK_WORDS[c.name], passed=c.passed, note=c.note)
                for c in claim.checks
            ],
            lead=claim.kind == "lead",
            flags=[
                FindingFlag(flag=f, reason=claim.flag_reasons.get(f, "flagged by cite"))
                for f in claim.flags
            ],
            places_matched=page.places_matched,
            places_given=[p for p in page.places_matched if p in given],
            proposable=why_not is None,
            not_proposable=why_not,
        )
        out.append(
            {
                "finding": finding.model_dump(),
                "normalized": claim.normalized,
                "date_sense": claim.date_sense,
                "store_key": store_key,
                "document": page.document,
            }
        )
    return out


def mark_held(records: list[Json], features: list[Json]) -> None:
    """A finding store already holds says so, and is not offered to Propose."""
    for record in records:
        held = held_in_store(record, features)
        if held is not None:
            f = record["finding"]
            f["in_store"] = held["status"]
            f["proposable"] = False
            f["not_proposable"] = f"store already holds it ({IN_STORE_WORDS[held['status']]})"


def reference_of(record: Json) -> str:
    return reference(Finding.model_validate(record["finding"]))


def _owner_words(text: str) -> str:
    noise = {"the", "co", "company", "corp", "corporation", "inc", "incorporated", "ltd", "of"}
    words = re.findall(r"[a-z0-9]+", text.casefold())
    return " ".join(w for w in words if w not in noise)


def _same_as_held(claim: Json, record: Json) -> bool:
    value = found_value(record)
    if "value_num" in value:
        return claim.get("value_num") is not None and (
            float(claim["value_num"]),
            claim.get("value_unit") or value["value_unit"],
        ) == (value["value_num"], value["value_unit"])
    return _owner_words(str(claim.get("value_text") or "")) == _owner_words(value["value_text"])


def held_in_store(record: Json, features: list[Json]) -> Json | None:
    """A claim store already holds for this value, of any status: accepted (known),
    candidate (proposed already) or rejected (ruled out). None if store holds none."""
    key = record["store_key"]
    for feature in features:
        for claim in objects_in(feature, "claims"):
            if claim["attribute_key"] != key:
                continue
            if key != "status" and _same_as_held(claim, record):
                return claim
            if key == "status" and claim.get("value_text") in ("under_construction", "operational"):
                year = str(record["normalized"].get("year"))
                bounds = [claim.get(b) or "" for b in ("start_earliest", "start_latest")]
                cited_text = any(c.get("role") == "states" for c in objects_in(claim, "citations"))
                if cited_text and any(b.startswith(year) for b in bounds):
                    return claim
    return None


def report(
    result: CiteResult,
    records: list[Json],
    ask_attributes: list[str],
    section_id: str,
    subject: str,
) -> list[Statement]:
    """What cite found and did not, for one search, all in code's words."""
    feature = Ref(type="feature", id=section_id, label=subject)
    if result.status != "ok":
        # A search that could not run says so: it is never worded as "not found".
        if result.status == "invalid":
            line = CITE_LINES["invalid"]
        elif any(s.step == "corpus" and s.errors for s in result.searched):
            line = CITE_LINES["journals_unreachable"]
        else:
            line = failed_line(result.failure)
        return [Statement(kind="searched", text=line, refs=[feature])]
    names = {section_id: subject}
    out = [finding_statement(r, None, names) for r in records]
    # Sources that disagree: kept side by side, never picked (house rule).
    by_attribute: dict[str, dict[str, str]] = {}
    for r in records:
        if RULES[r["store_key"]]["value_type"] == "quantity":
            same = by_attribute.setdefault(r["store_key"], {})
            same.setdefault(json.dumps(r["normalized"], sort_keys=True), r["finding"]["value"])
    # A section has one size at a time; it may have several owners at once (store keeps
    # joint owners), so two owners found are not a disagreement.
    for attribute, values in by_attribute.items():
        if len(values) > 1:
            out.append(
                Statement(
                    kind="worked_out",
                    text=one_full_stop(
                        f"The sources disagree on the {_what(attribute)}: "
                        f"{' and '.join(values.values())}. Both are shown; neither is picked."
                    ),
                    refs=[feature],
                )
            )
    found = {from_cite(c.attribute) for c in result.claims}
    for attribute in ask_attributes:
        if attribute in found:
            continue
        out.append(
            Statement(
                kind="searched",
                text=f"Searched, not found: the {_what(attribute)} of {subject}. "
                "Not found here does not mean it does not exist.",
                refs=[feature],
                attribute=attribute,
            )
        )
    # What was searched, whatever was found.
    out += search_steps(result, feature, ask_attributes, found=bool(records))
    # Passages cite read and turned down, in one line. An outage is not a verdict.
    turned_down = [
        a
        for a in result.attempts
        if a.claim is not None and not a.reason.startswith("reviewer unavailable")
    ]
    if turned_down:
        n = len(turned_down)
        out.append(
            Statement(
                kind="search_step",
                text=(
                    f"cite turned down {n} other proposed value{'' if n == 1 else 's'}: the "
                    "page did not say it, it was about another line, or it was ruled out."
                ),
                refs=[feature],
            )
        )
    return out


def search_steps(
    result: CiteResult, feature: Ref, attributes: list[str], *, found: bool
) -> list[Statement]:
    """What was searched, in code's words: our journals, with the counts and the pages
    listed for the search card, then the pages that could not be read."""
    out = [
        Statement(
            kind="search_step",
            text=_journals_line(step, attributes, found=found),
            refs=[feature],
            journals=JournalsSearched(
                passages=step.passages or 0,
                listed=len(step.page_leads),
                strength=step.strength,
                empty=step.empty,
                queries=[JournalQuery.model_validate(q.model_dump()) for q in step.asked],
                opened=sum(p.opened for p in step.page_leads),
                pages=[
                    JournalPage(
                        title=p.title,
                        page=p.printed_page,
                        url=p.url,
                        snippets=[JournalSnippet(text=s.text, spans=s.spans) for s in p.snippets],
                        opened=p.opened,
                    )
                    for p in step.page_leads
                ],
            ),
        )
        for step in result.searched
        if step.step == "corpus" and step.ran
    ]
    tried = [n for n in result.not_read if n.source]
    for unavailable, why in NOT_READ.items():
        if n := sum(p.unavailable == unavailable for p in tried):
            pages = f"{n} page{'' if n == 1 else 's'}"
            text = f"Could not be read: {pages} {why}. Not counted as searched."
            out.append(Statement(kind="search_step", text=text, refs=[feature]))
    return out


def matched_step(counts: Json, feature: Ref) -> Statement:
    """What our journals matched, while the search still runs."""
    journals = JournalsSearched.model_validate(counts)
    weak = f" {CITE_LINES['journals_weak']}" if journals.strength == "weak" else ""
    return Statement(
        kind="search_step",
        text=(
            f"Our journals: {_passages(journals.passages)}, {_pages(journals.listed)} listed.{weak}"
        ),
        refs=[feature],
        journals=journals,
    )


def _journals_line(step: CiteSearchStep, attributes: list[str], *, found: bool) -> str:
    """How a search of our journals went. A page is listed because a phrase is on it, so
    "nothing found" never says there is no evidence."""
    listed, years = len(step.page_leads), _years(step.years)
    if not listed:
        line = "journals_no_years" if step.empty == "years" else "journals_no_page"
        return CITE_LINES[line].format(years=years)
    return _listed_line(step, attributes, found=found) + (
        f" {CITE_LINES['journals_weak']}" if step.strength == "weak" else ""
    )


def _listed_line(step: CiteSearchStep, attributes: list[str], *, found: bool) -> str:
    listed, years = len(step.page_leads), _years(_years_matched(step))
    by_model = any(q.by == "model" and q.passages for q in step.asked)
    matched = "what the Agent asked about" if by_model else "its name or towns"
    opened = sum(p.opened for p in step.page_leads)
    one = listed == 1
    if not found and not opened:
        return CITE_LINES["journals_none_opened"].format(
            pages=_pages(listed),
            mention="mentions" if one else "mention",
            matched=matched,
            years=years,
            none="it was not" if one else "none was",
            what=" or the ".join(_what(a) for a in attributes),
            them="it" if one else "them",
        )
    if not found and opened < listed:
        return CITE_LINES["journals_some_opened"].format(
            pages=_pages(listed),
            matched=matched,
            years=years,
            opened=opened,
            was="was" if opened == 1 else "were",
            none="it did not give" if opened == 1 else "none gave",
            what=" or the ".join(_what(a) for a in attributes),
        )
    if not found:
        return CITE_LINES["journals_no_fact"].format(
            pages=_pages(listed),
            mention="mentions" if one else "mention",
            matched=matched,
            years=years,
            none="it did not give" if one else "none gave",
            what=" or the ".join(_what(a) for a in attributes),
        )
    return f"Searched our journals: {_passages(step.passages or 0)}, {_pages(listed)} listed, {opened} opened."


def _years_matched(step: CiteSearchStep) -> tuple[int, int] | None:
    spans = [q.years for q in step.asked if q.passages]
    if not spans:
        return step.years
    return min(first for first, _ in spans), max(last for _, last in spans)


def _passages(n: int) -> str:
    return f"{n:,} passage{'' if n == 1 else 's'}"


def _pages(n: int) -> str:
    return f"{n} page{'' if n == 1 else 's'}"


# What the model is told -------------------------------------------------------------------


def so_far(cite: Json, names: dict[str, str]) -> str:
    """The "Cite so far" block: what earlier searches in this chat found, in code's words.
    The model may name a finding by its handle; it never sees the passages to retell."""
    if not cite or not (cite.get("runs") or cite.get("pending")):
        return ""
    lines = ["", "Cite so far (earlier searches in this chat; code wrote these lines):"]
    for run in objects_in(cite, "runs"):
        subject = names.get(run["section_id"]) or run.get("subject") or "a section"
        what = ", ".join(_what(a) for a in run["attributes"])
        places = ", ".join(run.get("places") or []) or "no towns"
        lines.append(
            f"- searched {subject} (id {run['section_id']}) for {what}, by {places}, "
            f"reading {_years(run.get('years'))}: {run.get('outcome', 'running')}"
        )
        if run.get("ruled_out"):
            lines.append(
                "  ruled out: " + "; ".join(f"{_what(a)} {v}" for a, v in run["ruled_out"])
            )
    findings: dict[str, Json] = cite.get("findings") or {}
    for handle, record in findings.items():
        f = Finding.model_validate(record["finding"])
        subject = names.get(f.section_id) or "the section"
        flag = f" (in doubt: {'; '.join(x.reason for x in f.flags)})" if f.flags else ""
        lines.append(f"  - {handle}: {finding_sentence(f, subject)}{flag}")
    pending = cite.get("pending")
    if pending:
        what = " and ".join(_what(a) for a in pending["attributes"])
        lines.append(
            f"- waiting for towns to search for the {what} of section id {pending['section_id']}"
        )
    return "\n".join(lines)


def searched_on(cite: Json, section_id: str, network: str | None) -> None:
    """Keep the network of a section a search is asked for, for `on_network`."""
    cite["networks"] = {**object_in(cite, "networks"), section_id: network}


def on_network(cite: Json, network: str | None) -> Json:
    """What a question on `network` may know of the thread's searches: those of a section
    on it. One kept before networks were is shown everywhere, as it was."""
    known = object_in(cite, "networks")

    def here(section_id: str) -> bool:
        return known.get(section_id, network) == network

    pending = cite.get("pending")
    return {
        **cite,
        "runs": [r for r in objects_in(cite, "runs") if here(r["section_id"])],
        "pending": pending if pending and here(pending["section_id"]) else None,
        "findings": {
            handle: record
            for handle, record in object_in(cite, "findings").items()
            if here(record["finding"]["section_id"])
        },
    }


def latest_section(cite: Json) -> str | None:
    """The section a steering message with nothing attached is about (plan D9)."""
    if cite.get("pending"):
        return cite["pending"]["section_id"]
    runs = objects_in(cite, "runs")
    return runs[-1]["section_id"] if runs else None
