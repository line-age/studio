"""Agent tools. `propose_claim` is the only way a claim enters state: verifier, then judge.

The model finds addresses with its web search (websearch.py). These tools are the part
code owns: fetching a page's text, and checking a quote against it.
"""

import re
from typing import Any

from langchain.tools import ToolRuntime, tool
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.types import Command
from pydantic import BaseModel, Field

from src.cite import confidence, prompts, verifier, where
from src.cite.agent_limits import PAGE_READS
from src.cite.confidence import years_that_fit
from src.cite.judge import review
from src.cite.progress import progress, query_line
from src.cite.schemas import (
    ATTRIBUTES,
    Attempt,
    AttemptStage,
    Attribute,
    Citation,
    CiteAgentState,
    CiteContext,
    Claim,
    ClaimIn,
    NotRead,
    PageLead,
    PageRead,
    SearchTerms,
    Section,
    Unknown,
    Usage,
    short_id,
)
from src.cite.sources.base import Doc, NotReadable
from src.cite.sources.corpus import WIDER_YEARS, CorpusUnreachable, page_leads
from src.cite.sources.web import link_to_quote, place_of
from src.json_types import Json

Runtime = ToolRuntime[CiteContext, CiteAgentState]

# A document up to this many words is given whole; a longer one only where it mentions
# the words asked for.
WHOLE_DOC_WORDS = 1500
PASSAGE_WORDS = 1800
PASSAGES = 8
NOT_LISTED = "only the page leads can be read in this run"
ALLOWANCE_USED = (
    f"it would pass the {PAGE_READS} pages this run may open. Quote a page already open, or finish"
)


def _reply(
    runtime: Runtime, text: str, *, journal_words: str | None = None, **update: Any
) -> Command[Any]:
    return Command(
        update={
            **update,
            "messages": [
                ToolMessage(text, tool_call_id=runtime.tool_call_id, artifact=journal_words)
            ],
        }
    )


class PageArgs(BaseModel):
    url: str = Field(description="A page lead's address, or one from the web search results")
    find: list[str] = Field(
        default=[],
        description="Words or names to find in a long document, e.g. a town, a company",
    )


@tool("read_page", description=prompts.READ_PAGE, args_schema=PageArgs)
def read_page(url: str, runtime: Runtime, find: list[str] | None = None) -> Command[Any]:
    source = runtime.context.source
    if _off_limits(url, runtime):
        return _reply(runtime, f"Not read: {NOT_LISTED}")
    if _allowance_used(url, runtime):
        return _reply(runtime, f"Not read: {ALLOWANCE_USED}")
    try:
        doc = source.get(url)
    except NotReadable as e:
        return _reply(runtime, f"Cannot be read: {e}", not_read=[_refused(url, e, runtime)])
    progress(f"reading {doc.label}")
    text = passages(doc, find or [])
    shown = "\n".join(line for line in text.splitlines() if re.match(r"\[\d+\] ", line))
    return _reply(runtime, text, journal_words=shown, pages_read=[_page_read(doc)])


def _refused(url: str, why: NotReadable, runtime: Runtime) -> NotRead:
    progress(f"could not read {url}: {why}")
    listed = runtime.context.source.source_for(url)
    return NotRead(
        id=short_id(url), url=url, source=listed.domain if listed else "", reason=str(why)
    )


def _allowance_used(url: str, runtime: Runtime) -> bool:
    """Whether opening this page would pass the pages a search may open. Both tools open
    pages, and calls of one step do not see each other's: those asked before this one
    count as opened, unless they were past the allowance themselves."""
    opened = {place_of(p.url) for p in runtime.state.get("pages_read", [])}
    last = next((m for m in reversed(runtime.state["messages"]) if isinstance(m, AIMessage)), None)
    for call in last.tool_calls if last else []:
        if call["id"] == runtime.tool_call_id:
            break
        if (asked := call["args"].get("url")) and len(opened) < PAGE_READS:
            opened.add(place_of(str(asked)))
    return place_of(url) not in opened and len(opened) >= PAGE_READS


def _page_read(doc: Doc) -> PageRead:
    return PageRead(id=doc.url, url=doc.url, source=doc.source, title=doc.label)


def passages(doc: Doc, find: list[str]) -> str:
    """The document as numbered paragraphs: all of it when short or a single page, else
    the paragraphs that mention the words asked for, each with the one before and after."""
    paragraphs = doc.paragraphs()
    header = f"{doc.label} ({doc.source_name}); url={doc.url}"
    if doc.issue or len(doc.words) <= WHOLE_DOC_WORDS:
        return "\n".join([header, *(f"[{p}] {' '.join(ws)}" for p, ws in paragraphs.items())])
    wanted = [verifier.normalize(f) for f in find if f.strip()]
    if not wanted:
        return (
            f"{header}\nA long document ({len(paragraphs)} paragraphs). Call read_page "
            "again with `find`: the towns or the company to look for."
        )
    scored: list[tuple[int, int]] = []
    for p, ws in paragraphs.items():
        text = verifier.normalize(" ".join(ws))
        hits = sum(w in text for w in wanted)
        if hits:
            scored.append((hits, p))
    if not scored:
        return f"{header}\nNone of {', '.join(find)} is in this document."
    keep: set[int] = set()
    words = 0
    for _, p in sorted(scored, key=lambda s: (-s[0], s[1]))[:PASSAGES]:
        for near in (p - 1, p, p + 1):
            if near in paragraphs and near not in keep:
                if words + len(paragraphs[near]) > PASSAGE_WORDS and keep:
                    break
                keep.add(near)
                words += len(paragraphs[near])
    lines = [header, f"{len(scored)} paragraphs mention them; the best are shown."]
    lines += [f"[{p}] {' '.join(paragraphs[p])}" for p in sorted(keep)]
    return "\n".join(lines)


class ProposeArgs(BaseModel):
    url: str = Field(description="The address of the page the quote is on")
    quote: str = Field(description="Verbatim, contiguous text copied from read_page")
    claims: list[ClaimIn] = Field(min_length=1)
    line_quote: str = Field(
        default="",
        description="Only when the quote does not name the line: the sentence on the same "
        "page, verbatim, that says which line it is about",
    )


@tool("propose_claim", description=prompts.PROPOSE_CLAIM, args_schema=ProposeArgs)
def propose_claim(
    url: str, quote: str, claims: list[ClaimIn], runtime: Runtime, line_quote: str = ""
) -> Command[Any]:
    claims = [ClaimIn.model_validate(c) for c in claims]
    tried = "\n".join(q for q in (quote, line_quote) if q)
    ctx, state = runtime.context, runtime.state
    asked = state["section"].attributes
    if not_asked := [c for c in claims if c.attribute not in asked]:
        names = ", ".join(sorted({c.attribute for c in not_asked}))
        return _reply(
            runtime,
            f"Not asked for in this run: {names}. Propose only {', '.join(asked)}.",
        )
    previous = {a.id: a for a in state.get("attempts", [])}
    ids = (_attempt_id(url, tried, c) for c in [None, *claims])
    repeats = [previous[i] for i in ids if i in previous]
    if repeats and (repeats[0].claim is None or len(repeats) == len(claims)):
        reasons = "; ".join(sorted({a.reason for a in repeats}))
        return _reply(runtime, f"Already rejected: {reasons}. Find another passage.")

    if _allowance_used(url, runtime):
        return _reply(runtime, f"Not checked: {ALLOWANCE_USED}")

    terms = state["terms"]
    # A page a quote is checked on was opened, whether or not read_page asked for it first.
    opened: list[PageRead] = []
    refused: list[NotRead] = []
    try:
        if _off_limits(url, runtime):
            raise NotReadable(NOT_LISTED)
        try:
            doc = ctx.source.get(url)
        except NotReadable as e:
            refused = [_refused(url, e, runtime)]
            raise
        opened = [_page_read(doc)]
        checked = verifier.check(
            doc,
            quote,
            claims,
            terms,
            ctx.vocab,
            ctx.budget.quote_threshold,
            ctx.budget.min_quote_chars,
            state["section"].facts,
            line_quote,
        )
    except (NotReadable, verifier.Rejected) as e:
        stage = "source" if isinstance(e, NotReadable) else "verifier"
        attempt = _attempt(url, tried, None, stage, str(e))
        return _reply(
            runtime,
            f"Rejected: {e}",
            attempts=[attempt],
            pages_read=opened,
            not_read=refused,
        )

    attempts = [_attempt(url, tried, c, "verifier", why) for c, why in checked.rejected]
    replies = [f"Rejected {c.attribute}={c.value}: {why}" for c, why in checked.rejected]
    citation = _citation(doc, quote, checked, lead_of(listed(state), doc.url))
    section = state["section"]
    checks = confidence.passage_checks(
        checked, doc, terms, ctx.confidence.weights, section.place_facts
    )
    # What stands around the quote speaks first: a sentence given to name the line does
    # not hide that the quote's own paragraph is about another one.
    elsewhere = where.other_line(checked.own_context, section.line) or where.other_line(
        checked.context or quote, section.line
    )
    accepted: list[Claim] = []
    usage: list[Usage] = []
    for n, check in enumerate(checked.accepted):
        c = check.claim
        if _ruled_out(state["section"], c.attribute, check.normalized):
            reason = "this value was ruled out before the run"
            attempts.append(_attempt(url, tried, c, "ruled_out", reason))
            replies.append(f"Rejected {c.attribute}={c.value}: {reason}")
            continue
        failure = "the reviewer gave no verdict"
        try:
            verdict, used = review(
                ctx.judge,
                state["section"],
                check,
                checked,
                doc.date.isoformat() if doc.date else (str(doc.year) if doc.year else None),
                terms.map_year,
            )
        except Exception as e:  # noqa: BLE001 -- a judge failure rejects the claim, never accepts it
            verdict, used = None, {}
            failure = f"reviewer unavailable ({type(e).__name__}); try again later"
        usage += [
            Usage(
                id=f"{runtime.tool_call_id}:{n}:{model}",
                model=model,
                input_tokens=u.get("input_tokens", 0),
                output_tokens=u.get("output_tokens", 0),
            )
            for model, u in used.items()
        ]
        if verdict is None or verdict.verdict == "does_not_support":
            reason = failure if verdict is None else verdict.reason
            attempt = _attempt(url, tried, c, "judge", reason)
            # An outage is not a verdict: keep the id unique so a retry reaches the judge.
            if verdict is None:
                attempt.id += f":{runtime.tool_call_id}"
            attempts.append(attempt)
            replies.append(f"Rejected {c.attribute}={c.value} by the reviewer: {reason}")
            continue
        reasons = flag_reasons(terms)
        if elsewhere:
            reasons["other_line"] = elsewhere
        if verdict.verdict == "unclear":
            reasons["judge_unclear"] = verdict.reason
        accepted.append(
            Claim(
                id=f"{c.attribute}:{_value_key(check.normalized)}:{citation.id}",
                attribute=c.attribute,
                value=c.value,
                normalized=check.normalized,
                date_sense=checked.date_sense,
                checks=checks,
                flags=list(reasons),
                flag_reasons=reasons,
                citation_ids=[citation.id],
                judge_reason=verdict.reason,
            )
        )
        note = " (the reviewer was not sure)" if "judge_unclear" in reasons else ""
        replies.insert(0, f"Accepted {c.attribute}={c.value}{note}")
    for claim in accepted:
        progress(f"accepted {claim.attribute} {claim.value}")
    for attempt in attempts:
        if attempt.claim:
            progress(f"rejected {attempt.claim.attribute} {attempt.claim.value}")
    update: Json = {"attempts": attempts, "usage": usage, "pages_read": opened}
    if accepted:
        update |= {
            "citations": [citation],
            "claims": accepted,
            "attributes": {c.attribute: "found" for c in accepted},
        }
        replies.append(f"Citation {citation.id}: {doc.label}; date sense {checked.date_sense}.")
    return _reply(runtime, "\n".join(replies), **update)


class UnknownArgs(BaseModel):
    attribute: Attribute
    note: str = Field(min_length=1, description="What was searched and why nothing fits")


@tool("mark_unknown", description=prompts.MARK_UNKNOWN, args_schema=UnknownArgs)
def mark_unknown(attribute: Attribute, note: str, runtime: Runtime) -> Command[Any]:
    known = {*ATTRIBUTES, *runtime.state["section"].attributes}
    if attribute not in known:
        asked = ", ".join(runtime.state["section"].attributes)
        return _reply(runtime, f"Not asked for in this run: {attribute}. Asked for: {asked}.")
    if runtime.state.get("attributes", {}).get(attribute) == "found":
        return _reply(runtime, f"{attribute} already has a verified claim; not marked unknown.")
    return _reply(
        runtime,
        f"{attribute} marked unknown.",
        unknowns=[Unknown(id=attribute, attribute=attribute, note=note)],
        attributes={attribute: "unknown"},
    )


NEW_PAGES = 8
MOST_GROUPS = 4
MOST_IN_GROUP = 20
MOST_PHRASES = 50


class JournalArgs(BaseModel):
    together: list[list[str]] = Field(
        min_length=1,
        max_length=MOST_GROUPS,
        description=(
            "Groups of phrases. A passage is found when it holds one phrase of every "
            'group: [["Velmoor"], ["Tarn Hollow"]] is both towns in one passage; '
            '[["Velmoor", "Tarn Hollow"], ["pipe line", "gas line"]] is either town '
            "with either word"
        ),
    )
    without: list[str] = Field(
        default=[], description="Phrases a passage must not hold, e.g. another state"
    )
    from_year: int | None = Field(default=None, description="First year; default: the window's")
    to_year: int | None = Field(default=None, description="Last year; default: the window's")


@tool("search_journals", description=prompts.SEARCH_JOURNALS, args_schema=JournalArgs)
def search_journals(
    together: list[list[str]],
    runtime: Runtime,
    without: list[str] | None = None,
    from_year: int | None = None,
    to_year: int | None = None,
) -> Command[Any]:
    ctx, state = runtime.context, runtime.state
    if ctx.corpus is None:
        return _reply(runtime, "Not asked: our journals are not set up in this run.")
    terms = state["terms"]
    low, high = years_that_fit(terms)
    first, last = low - WIDER_YEARS, high + WIDER_YEARS
    years = (from_year or low, to_year or high)
    if years[0] > years[1] or years[0] < first or years[1] > last:
        return _reply(
            runtime,
            f"Not asked: the years must lie within {first} to {last}; the window is "
            f"{low} to {high}.",
        )
    groups = [kept for group in together if (kept := _phrases(group))]
    left_out = _phrases(without or [])
    if not groups:
        return _reply(runtime, "Not asked: give at least one phrase to look for.")
    count = sum(len(group) for group in groups) + len(left_out)
    if count > MOST_PHRASES or any(len(group) > MOST_IN_GROUP for group in [*groups, left_out]):
        return _reply(
            runtime,
            f"Not asked: at most {MOST_IN_GROUP} phrases a group and {MOST_PHRASES} in all.",
        )
    if unseen := _unseen([*(p for group in groups for p in group), *left_out], runtime):
        return _reply(
            runtime,
            f"Not asked: {', '.join(repr(w) for w in unseen)} is in nothing you were given "
            "or have read in this run. Ask with the section's places and states, the words "
            "for a line, or a name a page you read gives.",
        )
    try:
        asked = ctx.corpus.asked_by_model(runtime.tool_call_id, groups, left_out, years)
    except CorpusUnreachable as e:
        return _reply(runtime, f"Our journals could not be reached: {e}. Go on with the pages.")
    places = [form for forms in terms.places.values() for form in forms]
    known = listed(state)
    new = [
        lead
        for lead in page_leads(asked.hits, terms.names, places)
        if lead_of(known, lead.url) is None
    ][:NEW_PAGES]
    query = asked.query
    progress(query_line(query.together, query.years, query.passages, query.pages))
    said = f"{query.passages} passages on {query.pages} pages; {len(new)} not listed before." + (
        "" if new else " Nothing new to open: ask another way, or go on."
    )
    leads = [
        line for n, lead in enumerate(new, len(known) + 1) for line in prompts.page_lead(n, lead)
    ]
    return _reply(
        runtime,
        "\n".join([said, *leads]),
        journal_words="\n".join(leads),
        journal_queries=[query],
        leads_found=new,
    )


def _phrases(group: list[str]) -> list[str]:
    return list(dict.fromkeys(p.strip() for p in group if len(p.strip()) >= 2))


def _unseen(phrases: list[str], runtime: Runtime) -> list[str]:
    state = runtime.state
    terms, section = state["terms"], state["section"]
    given = [
        *(form for forms in terms.places.values() for form in forms),
        *terms.names,
        *terms.line_words,
        *(word for words in terms.fact_words.values() for word in words),
        *(form for forms in terms.states.values() for form in forms),
        *(
            form
            for fact in section.place_facts
            if fact.state
            for form in [fact.state, *runtime.context.vocab.states.get(fact.state, [])]
        ),
    ]
    read = [
        text
        for m in state["messages"]
        for text in [
            m.content
            if isinstance(m, HumanMessage)
            else m.artifact
            if isinstance(m, ToolMessage)
            else None
        ]
        if isinstance(text, str)
    ]
    seen = set(_words(" ".join([*given, *read])))
    return [phrase for phrase in phrases if any(word not in seen for word in _words(phrase))]


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.casefold())


def listed(state: CiteAgentState) -> list[PageLead]:
    return [*state["corpus"].page_leads, *state.get("leads_found", [])]


TOOLS = [search_journals, read_page, propose_claim, mark_unknown]


def flag_reasons(terms: SearchTerms) -> dict[str, str]:
    """A reason for each section flag, written by code for the reviewer."""
    if "low_confidence_no_places" in terms.flags:
        return {
            "low_confidence_no_places": "no place names were given, so the passage was "
            "matched on name and states only"
        }
    return {}


def _ruled_out(section: Section, attribute: str, normalized: Json) -> bool:
    return any(
        r.attribute == attribute and verifier.same_value(r.normalized, normalized)
        for r in section.ruled_out
    )


def _attempt_id(url: str, quote: str, claim: ClaimIn | None) -> str:
    what = "" if claim is None else f"{claim.attribute}={verifier.normalize(claim.value)}"
    return short_id(f"{url}|{verifier.normalize(quote)}|{what}")


def _attempt(
    url: str, quote: str, claim: ClaimIn | None, stage: AttemptStage, reason: str
) -> Attempt:
    return Attempt(
        id=_attempt_id(url, quote, claim),
        url=url,
        quote=quote,
        claim=claim,
        stage=stage,
        reason=reason,
    )


def lead_of(leads: list[PageLead], url: str) -> PageLead | None:
    """The page corpus listed at this address, however it is written; None: not listed."""
    return next((p for p in leads if place_of(p.url) == place_of(url)), None)


def _off_limits(url: str, runtime: Runtime) -> bool:
    """With web search off only the pages corpus listed may be read: the prompt says so,
    and this holds it."""
    return not runtime.context.web_search and lead_of(listed(runtime.state), url) is None


def _citation(
    doc: Doc, quote: str, checked: verifier.Verification, lead: PageLead | None
) -> Citation:
    ids = checked.match.word_ids
    return Citation(
        id=f"{short_id(doc.url)}:{ids[0]}-{ids[-1]}",
        source=doc.source,
        source_name=doc.source_name,
        document=doc.document,
        title=lead.title if lead else doc.title,
        date=doc.date,
        url=link_to_quote(doc, checked.match.page_text),
        printed_page=lead.printed_page if lead else None,
        in_journals=lead is not None,
        quote=quote,
        page_text=checked.match.page_text,
        passage=checked.context,
        places_matched=checked.places_matched,
        place_found_in=checked.place_found_in,
    )


def _value_key(normalized: Json) -> str:
    return ",".join(f"{v}" for k, v in sorted(normalized.items()) if k != "basis")
