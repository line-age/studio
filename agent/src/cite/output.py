"""RunResult assembly, and the result.json + static result.html a person checks."""

import html
import json
import time
from pathlib import Path

from langchain_core.messages import AIMessage

from src.cite import agent_limits, confidence, websearch
from src.cite.schemas import (
    ATTRIBUTES,
    Attempt,
    Citation,
    CiteContext,
    Cost,
    Limits,
    NotRead,
    RunResult,
    SearchStep,
    Section,
    SectionState,
    SourceSearched,
    Unknown,
    Used,
    WebSearch,
)
from src.cite.settings import PRICES, WEB_SEARCH_USD
from src.cite.sources.web import place_of
from src.clients.store_client import objects_in
from src.json_types import Json


def build_result(state: SectionState, ctx: CiteContext) -> RunResult:
    status = state.get("status", "running")
    given = state.get("section")  # raw JSON in, a `Section` once prepare has run
    section: Json = (
        given.model_dump(mode="json") if isinstance(given, Section) else dict(given or {})
    )
    searches = websearch.searches(state.get("messages", []), ctx.source.source_for)
    steps = searched(state, searches, ctx)
    if status != "running":
        return RunResult(
            status=status,
            reason=state.get("reason", ""),
            failure=state.get("failure"),
            section=section,
            terms=state.get("terms"),
            searched=steps if state.get("terms") else [],
            web_searches=searches,
            models=ctx.models,
        )
    terms = state.get("terms")
    if not isinstance(given, Section) or terms is None:
        raise ValueError("a search that ran has its section and its terms")
    asked = given.attributes
    attributes = state.get("attributes", {})
    unknowns = {u.attribute: u for u in state.get("unknowns", [])}
    attempts = state.get("attempts", [])
    pages_read = state.get("pages_read", [])
    citations = state.get("citations", [])
    not_read = missed(state)
    failed = [s.error for s in searches if s.error]
    if failed and len(failed) == len(searches) and not pages_read:
        # Nothing could be searched: that is a failure, never "not found".
        return RunResult(
            status="failed",
            reason=f"the web search could not run ({', '.join(sorted(set(failed)))})",
            section=section,
            terms=terms,
            searched=steps,
            web_searches=searches,
            limits=limits(state, searches),
            cost=cost(state, ctx, len(searches)),
            models=ctx.models,
        )
    if not pages_read and not citations and any(n.unavailable for n in not_read):
        # No page could be opened: the same, whatever was listed.
        return RunResult(
            status="failed",
            reason="the pages found could not be opened: their source did not answer",
            failure="pages_unavailable",
            section=section,
            terms=terms,
            searched=steps,
            web_searches=searches,
            not_read=not_read,
            limits=limits(state, searches),
            cost=cost(state, ctx, len(searches)),
            models=ctx.models,
        )
    for attribute in asked:
        if attributes.get(attribute) == "found":
            unknowns.pop(attribute, None)
            continue
        agent_note = unknowns[attribute].note if attribute in unknowns else ""
        note = unknown_note(attribute, steps, attempts, ctx.web_search)
        unknowns[attribute] = Unknown(
            id=attribute,
            attribute=attribute,
            note=f"{agent_note} {note}".strip(),
        )
    claims = confidence.settle(
        state.get("claims", []),
        {c.id: c.document for c in citations},
        ctx.confidence,
    )
    return RunResult(
        status="ok",
        section=section,
        terms=terms,
        citations=citations,
        claims=claims,
        unknowns=sorted(unknowns.values(), key=lambda u: _place(u.attribute)),
        attempts=attempts,
        searched=steps,
        web_searches=searches,
        pages_read=pages_read,
        not_read=not_read,
        limits=limits(state, searches),
        cutoff=ctx.confidence.cutoff,
        cost=cost(state, ctx, len(searches)),
        models=ctx.models,
    )


def _place(attribute: str) -> int:
    return ATTRIBUTES.index(attribute) if attribute in ATTRIBUTES else len(ATTRIBUTES)


def missed(state: SectionState) -> list[NotRead]:
    """The addresses that could not be read, each once, without those that opened on
    another try. A refusal says more than an outage before it: the site did answer."""
    settled = {place_of(p.url) for p in state.get("pages_read", [])}
    out: list[NotRead] = []
    for n in sorted(state.get("not_read", []), key=lambda n: n.unavailable):
        if place_of(n.url) not in settled:
            settled.add(place_of(n.url))
            out.append(n)
    return out


def searched(state: SectionState, searches: list[WebSearch], ctx: CiteContext) -> list[SearchStep]:
    """The steps of the search in order, each run or not: corpus, then the web.

    Every listed source is named, with what the search returned from it and what was
    read, so "not found" says exactly what it rests on.
    """
    corpus = state.get("corpus") or SearchStep(step="corpus", ran=False, why_not="not asked")
    read = state.get("pages_read", [])
    opened = {place_of(p.url) for p in read}
    by_model = state.get("leads_found", [])
    found = [*corpus.page_leads, *by_model]
    leads = [p.model_copy(update={"opened": place_of(p.url) in opened}) for p in found]
    listed = {place_of(p.url) for p in leads}
    pages_read = [p for p in read if place_of(p.url) not in listed]
    corpus = corpus.model_copy(
        update={
            "pages_read": len(read) - len(pages_read),
            "page_leads": leads,
            "asked": [*corpus.asked, *state.get("journal_queries", [])],
            "strength": None if by_model and corpus.strength == "weak" else corpus.strength,
            "empty": None if by_model else corpus.empty,
        }
    )
    not_read = missed(state)
    ran = [s for s in searches if not s.error]
    sources = [
        SourceSearched(
            domain=s.domain,
            name=s.name,
            results=sum(r.source == s.domain for q in ran for r in q.results),
            pages_read=sum(p.source == s.domain for p in pages_read),
            not_read=sum(n.source == s.domain for n in not_read),
        )
        for s in ctx.source.sources
    ]
    terms = state.get("terms")
    web = SearchStep(
        step="web",
        ran=bool(ran or pages_read),
        why_not="" if ran or pages_read else _why_no_web(searches, ctx.web_search),
        queries=[s.query for s in ran],
        sources=sources,
        pages_read=len(pages_read),
        years=terms.window if terms else None,
        errors=sorted({s.error for s in searches if s.error}),
    )
    return [corpus, web]


def _why_no_web(searches: list[WebSearch], allowed: bool) -> str:
    if not allowed:
        return "web search is off for this run"
    return "the search failed" if searches else "no search was made"


def limits(state: SectionState, searches: list[WebSearch]) -> Limits:
    calls = sum(isinstance(m, AIMessage) for m in state.get("messages", []))
    return Limits(
        web_searches=Used(used=len(searches), allowed=agent_limits.WEB_SEARCHES),
        pages_read=Used(used=len(state.get("pages_read", [])), allowed=agent_limits.PAGE_READS),
        model_calls=Used(used=calls, allowed=agent_limits.MODEL_CALLS),
        journal_queries=Used(
            used=len(state.get("journal_queries", [])), allowed=agent_limits.JOURNAL_QUERIES
        ),
    )


def unknown_note(
    attribute: str, steps: list[SearchStep], attempts: list[Attempt], web_search: bool
) -> str:
    """What "not found" rests on: what was searched and read, never that there is none."""
    corpus, web = steps
    journals = ""
    if corpus.ran:
        journals = (
            f"{len(corpus.page_leads)} pages of our journals listed, {corpus.pages_read} read"
            if corpus.page_leads
            else "No page loaded in our journals mentions the section's name or places"
        )
    if web.ran:
        read = [s for s in web.sources if s.pages_read]
        where = ", ".join(s.name for s in read) or "no page"
        text = (
            f"No verified passage. {journals + '; ' if journals else ''}"
            f"{len(web.queries)} web searches of the listed sources; "
            f"{web.pages_read} pages read ({where})"
        )
    elif journals:
        text = f"No verified passage. {journals}"
        if web_search:
            text += f"; {web.why_not}"
    else:
        return f"No verified passage; {web.why_not}."
    rejected = [a for a in attempts if a.claim and a.claim.attribute == attribute]
    if rejected:
        text += f"; {len(rejected)} proposed values rejected"
    return text + "."


def cost(state: SectionState, ctx: CiteContext, web_searches: int = 0) -> Cost:
    calls, tokens_in, tokens_out, usd = 0, 0, 0, 0.0
    priced = True
    agent_model = ctx.models.get("agent", "")
    entries = [
        (agent_model, m.usage_metadata)
        for m in state.get("messages", [])
        if isinstance(m, AIMessage) and m.usage_metadata
    ]
    entries += [
        (u.model, {"input_tokens": u.input_tokens, "output_tokens": u.output_tokens})
        for u in state.get("usage", [])
    ]
    for model, usage in entries:
        calls += 1
        tokens_in += usage.get("input_tokens", 0)
        tokens_out += usage.get("output_tokens", 0)
        price = PRICES.get(model.split(":")[-1])
        if price is None:
            priced = False
            continue
        usd += (
            usage.get("input_tokens", 0) * price[0] + usage.get("output_tokens", 0) * price[1]
        ) / 1e6
    started = state.get("started")
    return Cost(
        model_calls=calls,
        input_tokens=tokens_in,
        output_tokens=tokens_out,
        web_searches=web_searches,
        usd=round(usd + web_searches * WEB_SEARCH_USD, 4) if priced and entries else None,
        seconds=round(time.time() - started, 1) if started else None,
    )


def write_run(result: RunResult | Json, directory: Path) -> Path:
    result = RunResult.model_validate(result)
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "result.json").write_text(result.model_dump_json(indent=2))
    (directory / "result.html").write_text(render_html(result))
    return directory


def render_html(r: RunResult) -> str:
    e = html.escape
    s = r.section
    title = f"{s.get('pipe_id', '?')} / {s.get('section_id', '?')}"
    places = ", ".join(s.get("places", [])) or "no places"
    observations = objects_in(s, "observations")
    map_year = observations[0].get("year", "?") if observations else "?"
    reason = f": {e(r.reason)}" if r.reason else ""
    parts = [
        f"<h1>Cite run: {e(title)}</h1>",
        (
            f"<p class=meta>{e(places)} · {e(', '.join(s.get('states', [])))} · "
            f"map year {e(str(map_year))} · status <b>{e(r.status)}</b>{reason}</p>"
        ),
    ]
    if r.cost:
        usd = f"${r.cost.usd:.2f}" if r.cost.usd is not None else "cost unknown"
        parts.append(
            f"<p class=meta>{r.cost.model_calls} model calls, {r.cost.web_searches} web "
            f"searches, {r.cost.input_tokens:,} in / {r.cost.output_tokens:,} out tokens, "
            f"{usd}, {r.cost.seconds}s · {e(json.dumps(r.models))}</p>"
        )
    parts.append("<h2>Searched</h2><ol>")
    for step in r.searched:
        name = "Corpus" if step.step == "corpus" else "Web, the listed sources only"
        if not step.ran:
            parts.append(f"<li><b>{name}</b>: {e(step.why_not)}</li>")
            continue
        if step.step == "corpus":
            leads = "".join(
                f"<li><a href='{e(p.url)}'>{e(_at_page(p.title, p.printed_page))}</a></li>"
                for p in step.page_leads
            )
            parts.append(
                f"<li><b>{name}</b>: {len(step.page_leads)} pages listed, {step.pages_read} "
                f"read<ul>{leads}</ul></li>"
            )
            continue
        sources = "; ".join(
            f"{e(x.name)}: {x.results} results, {x.pages_read} read"
            + (f", {x.not_read} could not be read" if x.not_read else "")
            for x in step.sources
        )
        years = f", years {step.years[0]} to {step.years[1]}" if step.years else ""
        queries = "".join(f"<li class=quote>{e(q)}</li>" for q in step.queries)
        parts.append(
            f"<li><b>{name}</b>: {len(step.queries)} searches, {step.pages_read} pages "
            f"read{years}<br><span class=meta>{sources}</span><ul>{queries}</ul></li>"
        )
    parts.append("</ol>")
    parts.append("<h2>Claims</h2><table><tr><th>Attribute</th><th>Value</th>"
                 "<th>Kind</th><th>Confidence</th><th>Citation</th></tr>")  # fmt: skip
    citations = {c.id: c for c in r.citations}
    for claim in sorted(r.claims, key=lambda c: _place(c.attribute)):
        checks = ", ".join(
            f"{'+' if c.passed else '-'} {c.name.replace('_', ' ')}" for c in claim.checks
        )
        refs = ", ".join(
            f"<a href='#{_anchor(i)}'>{e(_reference(citations[i]))}</a>"
            for i in claim.citation_ids
            if i in citations
        )
        why = "; ".join(claim.flag_reasons.values())
        parts.append(
            f"<tr><td>{e(claim.attribute)}</td><td><b>{e(claim.value)}</b></td>"
            f"<td class={claim.kind}>{e(claim.kind)}</td>"
            f"<td>{claim.confidence:.2f}<br><span class=note>{e(checks)}"
            f"{'<br>' + e(why) if why else ''}</span></td><td>{refs}</td></tr>"
        )
    for u in r.unknowns:
        parts.append(
            f"<tr><td>{e(u.attribute)}</td><td><i>unknown</i></td>"
            f"<td colspan=3 class=note>{e(u.note)}</td></tr>"
        )
    parts.append("</table>")
    if r.citations:
        parts.append("<h2>Citations</h2>")
    for c in r.citations:
        parts.append(
            f"<section class=citation id='{_anchor(c.id)}'><h3>{e(_reference(c))}</h3>"
            f"<p class=meta>{e(c.source_name)} · <a href='{e(c.url)}'>open the page</a> · "
            f"places in {e(c.place_found_in or 'none')}: "
            f"{e(', '.join(c.places_matched) or 'none')}</p>"
            f"<blockquote>{e(c.page_text)}</blockquote></section>"
        )
    if r.not_read:
        rows = "".join(
            f"<li><a href='{e(n.url)}'>{e(n.url)}</a>: {e(n.reason)}</li>" for n in r.not_read
        )
        parts.append(
            f"<details><summary>{len(r.not_read)} pages could not be read</summary>"
            f"<ul>{rows}</ul></details>"
        )
    if r.attempts:
        rows = "".join(
            f"<li><b>{e(a.stage)}</b> {e(a.claim.attribute + '=' + a.claim.value if a.claim else 'quote')}"
            f": {e(a.reason)}<br><span class=quote>{e(a.quote)}</span> "
            f"<span class=meta>{e(a.url)}</span></li>"
            for a in r.attempts
        )
        parts.append(
            f"<details><summary>{len(r.attempts)} rejected proposals</summary><ul>{rows}</ul></details>"
        )
    return _PAGE.format(title=e(title), body="\n".join(parts))


def _anchor(citation_id: str) -> str:
    return "c-" + "".join(ch if ch.isalnum() else "-" for ch in citation_id)


def _reference(c: Citation) -> str:
    title = f"{c.title} ({c.date.isoformat()})" if c.date else c.title
    return _at_page(title, c.printed_page)


def _at_page(title: str, printed: str | None) -> str:
    return f"{title}, p. {printed}" if printed else title


_PAGE = """<!doctype html>
<html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body {{ font: 15px/1.5 system-ui, sans-serif; max-width: 900px; margin: 2rem auto;
  padding: 0 16px; color: #1d1d1f; background: #fff; }}
table {{ border-collapse: collapse; width: 100%; }}
td, th {{ border-bottom: 1px solid #ddd; padding: 6px 8px; text-align: left; vertical-align: top; }}
.meta, .note {{ color: #666; font-size: 13px; }}
.finding {{ color: #17643a; }} .lead {{ color: #9a5b00; }}
blockquote {{ margin: 0.5rem 0; padding-left: 1rem; border-left: 3px solid #e3b341;
  font-family: Georgia, serif; }}
.citation {{ margin: 2rem 0; }} .quote {{ font-family: Georgia, serif; }}
</style></head><body>
{body}
</body></html>
"""
