# cite: the search engine

How one section becomes checked citations. The Agent runs it in its own process when a
person presses Search (`src/cite/local.py`); nothing else calls it. Read this
before changing its nodes, tools, verifier, confidence or web source.

It was a service of its own until 2026-12-05; it moved here unchanged, so its code
keeps its own shape: flat modules, one job each, and the graph only wires them.

## Rules

- **A claim enters only through `tools.propose_claim`**, which runs `verifier.check` and
  then the judge. Never loosen a check (page fetched by code, quote on the page, value
  in the quote, place looked for) or add another path for claims. A page lead (a page corpus lists) is
  never evidence: it is opened with `read_page` like any other page before a quote. A claim that fails
  either is an attempt, not a result.
- **Unknown stays unknown.** An attribute with no verified claim is `unknown`, with a
  note on what was searched. A search that could not run is `failed` with a reason,
  never an empty "not found".
- **Dates keep their sense** (`by`, `laying`, `completed`, `in_operation`). A map year
  proves only "by that year".
- **Input values are hints for searching, never claims.**
- **Confidence is code's**: `confidence.py` sums the checks that passed, with weights and
  the cut-off in `config/confidence.toml`. No model sets or adjusts it. It counts checks;
  it is not a probability.
- **Pages come only from the listed sources** (`config/sources.toml`), fetched as text
  by `sources/web.py`. Nodes and tools never call a source directly.
- **Dependencies come through the runtime context** (`CiteContext`): models, the web
  source, vocabulary, confidence settings, budget. Never build a model client in a node
  or tool.
- **Prompts and tool descriptions live in `prompts.py`**; vocabulary, sources and
  weights in `config/`.

## Layout

| Module | Job |
|---|---|
| `graph.py` | the `StateGraph` over `SectionState`: `prepare -> agent -> finish` |
| `agent_limits.py` | the most one search may do: web searches, pages read, model and tool calls |
| `schemas.py` | state, the section, terms, citations, claims, checks, attempts, what was searched, `RunResult`, `CiteContext` |
| `websearch.py` | the model's own web search, limited to the listed domains, and reading what was searched out of the model's messages |
| `tools.py` | the model's tools: `read_page`, `propose_claim`, `mark_unknown` |
| `terms.py` | section to `SearchTerms` (places, state forms, name variants, years) |
| `verifier.py` | checks and normalizers: quote, value, place, name, date sense |
| `confidence.py` | each claim's checks, its confidence, finding or lead |
| `judge.py` | called by `propose_claim`: does the quote say this value about this section |
| `output.py` | `RunResult` assembly; `result.html` for scripts |
| `sources/` | `base.py` (a document as text), `web.py` (fetch a listed address as text, one page of a journal issue included, or read a recorded one), `corpus.py` (which journal pages mention the section) |
| `models.py` | `cite_session()`: the real models and web source |
| `stop.py` | a stop token a run checks before each model call |
| `progress.py` | step lines on the run's custom stream |
| `settings.py` | settings and paths |
| `config/` | `sources.toml`, `confidence.toml`, `vocab.toml` |
| `scripts/` | `run.py` (one section end to end, paid), `record.py` (record a page for tests, free) |

Tests are in `tests/cite/`, evals in `evals/cite/` (its README says which cost money).

## The graph

**One section = one graph run.** `graph.py`
builds a `StateGraph` over `SectionState` (`schemas.py`) with three
nodes. The steps are plain functions in their own modules, so each is tested on its
own; the graph only wires them:

- `prepare` (code) runs, in order:
  - `load_section`: validates and normalizes the input and opens the attribute
    checklist: the attributes asked for in `section.attributes` (default the four
    with rules of their own: build date, owner, diameter, type; any other is described
    in `section.facts`: what it means, its kind, its units and the words beside it). Values in `ruled_out` are normalized here, and
    `places_given` must name entries of `places`. A bad section ends here with
    `status: invalid`.
  - `search_terms`: places (plus rule variants and period state forms like "Ill."),
    name variants (hints only) and the years asked for (`search_window`), as given.
  - `ask_corpus`: corpus, our own index of the journals, is asked first, every run (see
    "Corpus" below). What came of it is the `corpus` step of the result.
  - The starting message: the section, the attributes asked for, the page leads, the
    listed sources. No page is read before the agent starts.
- `agent` runs a LangChain `create_agent` subgraph; if the model keeps failing after
  retries, the node ends the section `status: failed` with the reason. Its state
  (`CiteAgentState`) shares `messages`, `citations`, `claims`, `attempts`, `attributes`,
  `pages_read` and `not_read` with `SectionState`. In a loop the model searches the web
  (the provider runs the search and writes the results into the model's message), opens
  results with `read_page`, and proposes. `context_model` (a `wrap_model_call`
  middleware) offers the search tool with the searches still allowed, withdraws it when
  none are left, and takes up a turn the provider paused. Built-in middleware enforces
  the rest of the budget (`ModelCallLimitMiddleware`, `ToolCallLimitMiddleware`) and
  retries transient failures (`ToolRetryMiddleware` on `SourceUnavailable`,
  `ModelRetryMiddleware`); `keep_outages` keeps a page whose source still does not answer
  as `not_read`.
- `finish` (code) settles each claim's confidence (a second source, sources that
  disagree), writes every still-open attribute as `unknown` with a note on what was
  searched, and assembles the `RunResult`. If every web search failed and nothing was
  read, or no page could be opened because its source did not answer, the result is
  `failed`, never an empty "not found".

Search is the model's own web search, limited to the domains in `config/sources.toml`,
at most 6 searches, 6 pages and 10 model calls a run (`agent_limits.py`). A page opened
only to check a quote is one of the 6. There is no ranking between sources.

The run reports progress (`corpus`, `searching the web`, `reading`, `could not read`,
`accepted`, `rejected`) on the run's custom stream, for a person watching the run.

Print the graph with
`uv run python -c "from src.cite.graph import graph; print(graph.get_graph().draw_mermaid())"`
and regenerate this block when nodes change (styling lines dropped). `prepare` skips
the agent when the section is invalid:

```mermaid
graph TD;
	__start__([__start__]) --> prepare;
	prepare -.-> agent;
	prepare -.-> finish;
	agent --> finish;
	finish --> __end__([__end__]);
```

## State

`SectionState` holds the input `section`, the built `terms`, the `attributes`
checklist, the agent `messages` (`add_messages`), and the accumulating `citations`,
`claims`, `attempts`, `unknowns`, `pages_read`, `not_read`, the `corpus` step and judge
`usage`, plus `status` and the
final `result`. The same keys and reducers appear in `CiteAgentState`. List fields use
`merge_by_id`, not `operator.add`: the `create_agent` subgraph hands its whole list back
to the parent, and `operator.add` would duplicate every item.
Nodes return partial updates; nothing mutates state in place.

The engine stores nothing itself but a cache of the pages it fetched
(`.data/cite/web/`). It runs with no checkpointer: a search lives as long as its run in
`LocalCite`, and the result is handed to the Agent's graph or, by scripts, written to
`.data/cite/runs/`.

## Dependency injection

The graph is `StateGraph(SectionState, context_schema=CiteContext)`, and the agent is
created with the same `context_schema`. Nodes take `runtime: Runtime[CiteContext]`, and
tools take `runtime: ToolRuntime[CiteContext, CiteAgentState]`, which also gives them
`runtime.tool_call_id` for their `ToolMessage`. `CiteContext`
(`schemas.py`) holds the agent model, the judge, the source
(`WebSource`), vocabulary, confidence settings and budget. The agent model reaches `create_agent`
through a `wrap_model_call` middleware that swaps in `runtime.context.agent_model`, so
the graph compiles at import without a model client; call limits are fixed in
`agent_limits.py`. Models come from
`init_chat_model("provider:model")` with retries left to middleware.

Tools that change state return `Command(update={…, "messages": [ToolMessage(…)]})`;
read-only tools return text.

`models.py::cite_session()` builds the real context for `LocalCite`, scripts and evals.
Tests build their own context with fakes and the web source in offline mode
(`tests/cite/support.py`).

## Verification

Verification is enforced in code, not prompts. The model can record a claim only by
calling `propose_claim`, which runs `verifier.check`:

1. The document was fetched by code from a listed source (`sources/web.py`). An address
   off the list, or one that cannot be read as text, is an attempt at stage `source`.
2. The quote matches the document's text, tolerant of OCR noise (fuzzy alignment with
   a threshold). Then the quote's words are walked in order over the document: words of
   4+ letters may differ by OCR noise, short words and numbers must match exactly, and
   a word the quote skips fails ("is laying" for "is not laying").
3. Each claimed value is stated in the quote after normalization ("ten-inch" = "10-in.";
   `verifier.normalize_value` is the one normalizer, also used for `ruled_out`).
   A build year comes from the quote, or from the document's date only when the quote
   describes laying, completion or entry into operation and states no other year; it
   is never later than the map year.
4. The section's places (its states only when it has no places) and its name are
   looked for in the quote, then its paragraph and headline, then `line_quote`: the
   sentence of the same article that names the line, for a value given in another
   paragraph. It must be on the page, within 800 words of the quote, and never proves a
   value. What was found feeds the
   confidence; nothing is rejected for it.
5. The date sense is recorded.
6. A value the input ruled out (`ruled_out`) is rejected as an attempt at stage
   `ruled_out`, before the judge. Claims for attributes not asked for are refused.
7. The judge reads each claim that passed: does this quote say this value about *this*
   section? Real trade-journal sentences often mention several lines at once ("a 10-in. line from
   Sandoval to Patoka … its 12-in. line from Patoka to Vandalia"), which pass every code
   check. `does_not_support` is an attempt; `unclear` keeps the claim as a lead with a
   `judge_unclear` flag.

A failed check or a judge rejection returns `Rejected: <reason>` to the model as a tool
message, while it can still look for the right passage, and is kept as an `Attempt`.

## Confidence

Every claim carries `checks`, a `confidence` from 0 to 1 and a `kind`. Code sets all
three; no model is asked (`confidence.py`).

| Check | Passes when | Adds |
|---|---|---|
| `quote_on_page` | always, for a claim: the verifier rejects any other quote | 0.40 |
| `company_near` | the section's name, in any of its forms, is in the quote, its paragraph or headline | 0.20 |
| `town_near` | a place of the section is in the quote, its paragraph, headline or `line_quote`; when only one is named, it is within 8 km of the drawn line | 0.15 |
| `date_fits` | the document's year is inside the years asked for; without any, within five years up to the map year | 0.10 |
| `second_source` | another document has a claim with the same attribute and normalized value | 0.15 |

The confidence is the sum of what passed. At or above the cut-off (0.6) a claim is a
`finding`; below it, or when the judge was `unclear`, a `lead`. Two documents that give
different values are both kept and both flagged `sources_disagree`. Weights and the
cut-off live in `config/confidence.toml`; they are starting values, not measured, so the
number counts checks and is not a chance of being right.

## Source

`sources/base.py` defines a document: an address, the listed source it belongs to, a
title, a date when the source gives one, and its words in reading order with the
paragraph each stands in. There are no page images and no word positions.

- `web.py` fetches one address as text. The list in `config/sources.toml` is checked
  first: an address on no listed domain (or a subdomain of one) raises `NotAllowed` and
  no request is made. Two routes: `internet_archive` reads an item's plain text file
  and its catalogue record, whatever page of the item the address names; `html` reads a
  page's visible text. A refusal, a page that needs a browser or a file that is not
  text raises `NotReadable` with the reason; the run records it in `not_read`.
- Every document read is kept as one gzipped file under the cache directory. Offline
  mode (`offline=True`) reads those files only: tests use `tests/cite/fixtures/web/`,
  added with `src.cite.scripts.record`.
- `corpus.py` asks corpus which journal pages mention the section ("Corpus", next).

## Corpus

`CITE_CORPUS_URL` is the address of corpus; empty, nothing is asked and the step says so.
Code asks it first (`sources/corpus.py`, `POST /api/v1/search`): any form of
the section's name, then the name and any of its places in one passage; with no places
only the first. With no name, or a name no passage holds, the places are asked strictest
first: two of them in one passage; one with a word for a line (`line_words` in
`vocab.toml`, and the line type's own); the same with the words a page writes beside each
fact asked for (`fact_words`); when all of it lists fewer than six pages, a place with a
word for a line five years wider either side; and one alone. Pages are ordered by what
they hold: more of the places first, then a word for a line, then the facts' words. Pages from the strict steps are `strength`
"strong"; when only a place alone found pages they are "weak", and the model is told so.
Nothing found at all: `empty` says whether the journals hold nothing for the years
("years": no passage with a word for a line in them) or nothing on the places ("towns").
The years are the search window or, without one, the five years up to the map.

Then the model asks it itself, with `search_journals` (`tools.py`): groups of phrases
that must stand in one passage, phrases to leave out, and years. Code checks each call
before it is sent: every word of every phrase is in what the model was given (places,
names, words for a line, the states of the section's towns) or in a lead or a page it
read in this run; the years lie within the window, or up to five either side; at most 8
calls a run (`agent_limits.py`). Pages it finds join the page leads and may be opened.
Every question, code's and the model's, is kept in the step's `asked`, with what it
matched. Passages are merged by page, the pages with name and
place first, and at most 10 become `page_leads`: title, date, printed page, the words
around each mention, and a link to that page. The model may open 6 pages a run, so it
chooses among them. With web search off, code lets it read those pages and no other.

A link to one page (`archive.org/details/<item>/page/n<leaf>`, exactly) is read as that page alone and
shown whole. Each of its lines is a paragraph, so a town elsewhere on the page does not
count as beside the quote. Its citation has `printed_page`, a `url` that opens the page,
and the issue as its `document`: two pages of one issue are one source.

What can come of it, told apart in the result:

| Outcome | `ran` | `page_leads` |
|---|---|---|
| no address set, or no name or place to look for | false, `why_not` | empty |
| could not be reached | false, `why_not` and `errors` | empty |
| no match in what is loaded | true | empty |
| matches; a claim held up, or none did | true | filled |

Web search can be turned off for a run (`CiteContext.web_search`, `run.py --no-web`); it
is on by default. With it off, a run whose corpus step did not run is `failed` with the
reason, and one with no match ends without calling the model. Every search Studio starts
runs with it off (`LocalCite`), and with no `CITE_CORPUS_URL` the Agent offers none.

The step also says how many passages the searches its pages came from matched
(`passages`, corpus's own count for the largest of them, never a sum) and which page leads the model opened. Each
snippet keeps the phrases it holds and where they stand; one with the name and a place
comes first on its page. Once corpus has answered, the passages and pages listed go out as
one `journals` event, for a person watching.

## Output

`RunResult` (schema 0.4) holds the section, citations (source, document, title, date,
quote, the document's own words, the passage around them, a link, places matched),
claims (attribute, value, normalized value, date sense, kind, confidence, checks, flags
with reasons, linked citations), unknowns with notes, rejected attempts, cost and the
terms used. What was searched is said three ways: `searched` (the steps in order,
corpus then web, each run or not with why, the words searched, every listed source with
its results, pages read and pages not read), `web_searches` (each search as the
provider reported it) and `not_read` (addresses that could not be read). `limits` says
what the run used of what it was allowed, and `cutoff` where a finding starts.
Conflicting values are kept side by side, never resolved. `output.py` also writes a
static `result.html`.

## How the Agent runs it

`LocalCite` (`src/cite/local.py`) starts one search at a time in a worker
thread (it refuses a second, which the graph tries again until its turn comes): `graph.stream({"section": ...}, stream_mode=["custom", "values"])`. Progress
lines become the search's steps, and what corpus matched its counts; the last state's `result` is what `report_cite_search`
reads (`src/flows/cite_result.py`, against `contract/cite-result.schema.json`). The
models are made on the first search, so the service starts with no key. The engine runs
untraced, whatever `AGENT_TRACING` says.

Stopping: the Agent's graph touches the run on every pass of `follow_cite_search`. When nothing
has touched it for 15 seconds (Studio's Stop ended the graph's run), or after 20
minutes, the watcher sets the run's stop event; `stop.check()` raises before the next
model call. The model call in flight finishes and is discarded, and the search ends
`stopped`, with no result.
