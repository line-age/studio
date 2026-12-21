---
title: "Studio: the Agent answers with widgets, new tools and places"
type: feat
status: active
date: 2026-12-14
issue: line-age/studio#90
origin: lineage-workspace docs/brainstorms/2026-12-14-agent-widgets-in-the-chat-requirements.md (local)
---

# Studio: the Agent answers with widgets, new tools and places

## Overview

line-age/studio#91 built the widget shell, its blocks, the charts, the working states and
the citation cards in Storybook. This plan puts them in the chat and gives them data:
the Agent's new tools (count, gaps, history, styling, map context, journals, places) and
the writes and reads in store they need. Requirements R1 to R22 are the origin
document's. The owner's decisions of 2026-12-14 are carried as they are (see origin):
everything in one studio PR; Accept is one write, found by the Agent and accepted by the
person; Colour a set, map context and the three search-card additions are in; the
Unknown switch in Filter and thumbs (analysis R36) are out.

## What exists (measured on studio `origin/main` 6dd5d6f, store `main` 8c74aa7, corpus `chore/deployment` cc753a7)

**Chat (frontend).**
- `use-agent.ts` reads the LangGraph `values` stream. Live progress is only
  `steps {text, done, by}`, written at node boundaries. The answer arrives as one JSON
  object in `additional_kwargs.answer`.
- `agent-statement.tsx:373-416` routes each statement by `STATEMENT_KINDS[kind].drawn`
  (`statement-kinds.ts:45-80`). `view_change` goes to `AgentFoundSet`, which splits it
  into Look, ViewSet, FilterSet and SelectSet.
- Nothing tells the chat which tool is running. `tool-words.ts` and `widget-spec.ts` are
  connected to nothing.
- Today's Propose is a chat turn: `actions.propose` posts `POST /bundles` with cite's
  pipeline token as a candidate, and the inbox then accepts it as the person through
  `POST /claims/{id}/reviews`.
- A question carries `view: Looking`, made of chip words and counts. It carries no
  bounds, zoom or edition. No state holds "editions shown"; the nearest is the First
  shown filter (`firstSeenEditions`).
- Map colour is per pipeline only (`pipeline-style.ts`, seven raw hex values, in
  localStorage). The Agent's style colours (teal/slate/...) are not applied: they are
  refused at `agent-view-set.tsx:91`. `components/legend.tsx` is not used anywhere.
- Help: `help-words.json`, the same in both repos, plus hand-written help lines in
  `agent/src/answer/render.py` (`capabilities`, `help_*`). The tour is in
  `help/steps.ts`.

**Tests that freeze the chat.**
- 22 contract examples (`agent/contract/examples/answer-*.json`), read by
  `use-agent.test.ts`.
- Per-card tests, and eight whole-panel tests with a mocked `useAgent`.
- No recorded reply drives the whole conversation.

**Agent.**
- Seven read tools, `TOOL_CALLS = 4`, `MODEL_CALLS = 6`, and a ~12 KB system prompt that
  names the tools by hand.
- The store client is GET only. Counts are made in Python over `/sections`.
- The corpus adapter is a stub (`cite/sources/corpus.py`).
- The import linter forbids `tools` from importing `cite`.
- The replay key hashes the prompt and every tool schema, so any tool change makes every
  recording stale. `evals/recorded/` is not committed on `main`.
- Contract version 4. Studio's statement kinds are a closed `z.enum`, and an answer that
  fails to parse is not shown. The Agent and Studio therefore ship together.

**Store.**
- A pipeline's claim is always a candidate, and only a person accepts it. One call
  cannot hold claims from two actors.
- `reject` works on an accepted claim, but nothing reverses a rejection. Claims and
  citations are append-only.
- There is no endpoint that adds a citation to an existing claim.
- There is no history endpoint: `audit.history` and `review.created_at` are in the
  database only.
- There is no count endpoint. `/sections` (limit 10,000) carries `shown_years`,
  `gone_year`, `traced_by` and accepted claims, but no length and no state.
- There are no spatial queries beyond `bbox`. Historical counties (Newberry, dated, with
  `state_terr`) are in `reference.historical_county`, with no API.

**Corpus.**
- `POST /api/v1/search` exists on `chore/deployment`, not on `main`. It takes phrases
  with AND, OR and NOT, a journal and a date range, and returns passages with `total`.
  There is no count by year.
- Staging indexes only Pipeline & Gas Journal (1922 to 1956).

## Key technical decisions

- **KTD1. Freeze, then refactor, then add** (workspace AGENTS.md). The freeze adds a
  recorded-thread harness: Conversation rendered from saved LangGraph thread values
  through a fake transport, one recorded thread per drawn statement kind. Agent side:
  scripted-model answers for today's eval cases, kept as JSON. No frozen test is edited
  until the swap commits, which change behaviour on purpose and say so.
- **KTD2. Code builds widgets; the model never does** (R2). A new statement kind,
  `widget`, is code-written (`FIXED_KINDS`) from a tool's artifact. The model's draft
  names the artifact's handle (W1...), as it names features today. The Python
  `WidgetSpec` (pydantic) mirrors `widget-spec.ts`. A parity test in
  `answer-contract.test.ts` walks both schemas, as it does for kinds. Contract version
  5; Studio still reads 1 to 4.
- **KTD3. The tool at work is streamed.** A tool middleware writes
  `{tool, phase: start|end, outcome}` through `get_stream_writer()`. Studio reads the
  `custom` stream mode beside `values` (the way `LocalCite` already reads cite). The
  `custom` support of `useStream` is checked in the `@langchain/react` docs before it is
  built. If it is missing, the working line names the tool at node boundaries only (as
  steps do today) and the PR says so.
  - Planning shows when the model asks for two or more tools in one call.
  - Reading the result is a Studio timer that shows after 400 ms.
  - Waiting for you is the state of any search_offer or change waiting for its press.
- **KTD4. Accept is one store call, made by Studio as the person** (R9).
  - Store's `POST /bundles` gains a per-claim `found_by` naming a pipeline agent by its
    name (`cite`; store keys pipeline agents by name and only updates the version, so a
    version in it would break on every cite commit). It is allowed only on a person's
    bundle with status accepted.
  - Store then records the claim as asserted by that agent, with the person's accept
    review, in one transaction. Store checks that `found_by` is a known pipeline agent.
  - Trust: the person vouches that the Agent found it. The citation and the audit row
    keep it checkable.
  - The Agent then writes nothing at all: `actions.propose`, `store_writer.py` and its
    use of `STORE_CITE_TOKEN` go, and the inbox no longer lists cite's findings.
  - The bundle is built in Studio (`store/write.ts`), carrying over `store_writer.bundle`
    and its tests.
- **KTD5. Same value already in store** (R9): a bundle's `claim_citations` adds the
  source to the claim that holds the value, in the same one call (built in place of the
  `POST /claims/{id}/citations` first planned: it reuses the bundle's sources and refs).
  A person only, append-only.
  - Undo after Accept rejects the new claim with the review note "undone".
  - Undo after a source was added is not offered, since citations cannot be removed. The
    card says so.
- **KTD6. One card per source.** cite_flow groups findings by `url` and `quote` into a
  `SourceFound`: where, the words, a `match` span, rows (attribute, value, confidence,
  in_store, proposable), checks, lead, and `found_by` (cite's agent name, which Studio
  puts in the bundle). Out of date is worked out in Studio, by
  comparing a row's `in_store` with the network as loaded.
- **KTD7. Counting stays in the Agent** (R15, R16): over `/sections` as today, length
  from geometry in `worked_out`, Unknown as its own group. No count endpoint in store
  (YAGNI at ~2,300 sections; the 10,000 limit is noted as a risk).
- **KTD8. History is a store read** (R17): `GET /history?network&since&until&feature_id&attribute`.
  It is read from the claims, their citations and their reviews, with times and actor
  names, not from `audit.history` (analysis R17). The Agent reads it; Show in History
  opens the right panel's History tab.
- **KTD9. Styling is per session, through `chatView`** (R18, analysis R22).
  - Two new look kinds: `colour_by {attribute}` and `colour_set {section_ids, fade_others}`.
  - Colours are `--chart-1` to `--chart-5`. Values past five fold into "others" in
    `--muted`. Unknown stays dotted in its own colour.
  - The legend shows under the done line and as a block in `map-key.tsx`.
  - The old teal/slate enum is replaced. Pipeline colours (localStorage) are kept;
    `colour_by` wins while it is on.
- **KTD10. Map context** (R19): `Looking` gains `bounds`, `zoom` and `editions` (the
  First shown filter, the only "editions shown" Studio has). Each shows as a chip in the
  composer and can be removed before sending.
- **KTD11. Corpus is free, so the model may call it** (R20).
  - A new `clients/corpus_client.py` uses `POST /api/v1/search`.
  - The import linter allows `tools` to import `clients.corpus_client`; `cite` stays
    forbidden.
  - The cite corpus adapter is unstubbed with the same client.
  - Mentions per year makes one query per year, at most 42 (1920 to 1961), four at a
    time, and caches the results.
  - Corpus needs `chore/deployment` merged; no new corpus code is planned.
- **KTD12. Places live in store** (R22).
  - State and county come from `reference.historical_county` at the section's date.
  - Towns come from GNIS populated places, and rivers from Natural Earth 10m rivers,
    both public domain. They are loaded like the counties.
  - Store gains:
    - `GET /sections/{id}/places`: towns near the line, each with its distance in km
      from the line, nearest first; counties and states crossed; rivers crossed. Each
      is marked dated or present-day;
    - `GET /sections?near=lon,lat,km&county=&state=&crosses_river=` for filters;
    - `GET /places?q=` to find a town by name (for "near Sampletown").
  - No fixed distance (the owner, 2026-12-14: "5 km is just not good, it should be close
    by and the LLM should decide"). Store returns candidates up to a wide outer bound with
    their distances. The Agent picks which are close enough for the question: a town, a
    county or a state, whichever fits.
  - Rivers matter least (the owner). They are built last in the store PR and may move
    to a later PR if they cost more than they give.
  - GNIS names carry no dates, so a town is marked "present-day name" (analysis R4).
- **KTD13. Tool budget.**
  - New model tools: `count_sections`, `read_history`, `search_journals`,
    `count_mentions`, `places_along`, `find_by_place`.
  - Gaps go through `find_sections` and `/missing`.
  - Style, filter, columns and context go through `view_flow` and the draft's view
    statement, not new tools.
  - `TOOL_CALLS` 6 and `MODEL_CALLS` 8, behind config (the owner, 2026-12-14). C15's
    paid run checks they are needed: a scripted model cannot show how a real model
    picks tools.
  - The prompt names a new tool in the commit that adds it (C2's generated list was
    dropped: see C2).

## Repos and order

1. **store** (one PR, merged first): `found_by` on accepted claims; `claim_citations` in a bundle;
   `GET /history` (with review times); places data, migrations and loader;
   `/sections/{id}/places`; place filters on `/sections`. Invented fixtures; scenarios
   in `docs/scenarios.md`; `research/store-api.md` updated.
2. **corpus**: `chore/deployment` merged to `main` (existing work, not ours to merge
   without its owner); the local port set to `controlplane/ports.md`'s 47140. Until it
   merges, C13 runs against a local corpus built from `chore/deployment`.
3. **studio** (one PR, this plan), read commit by commit.

## The studio PR, in commits

Worktree `studio-agent-chat`, branch `feat/agent-in-chat` off `origin/main`. Before each
push: `pnpm check` in the Playwright image (`frontend/scripts/visual.sh`) and
`agent/scripts/check`.

**C0. Plan.** This file.

**C1. Freeze the chat (tests only, no app code).**
- Frontend: a `recorded-thread` harness renders `Conversation` from saved thread values
  through a fake LangGraph transport. One recorded thread per drawn kind (sentence,
  next step, notice, change card, search offer through to done, edit offer, each
  view_change split, finding and proposed, inbox accept), each checked as a person
  sees it.
- Agent: the scripted cases' answers saved as JSON and compared.
- Coverage of `panels/agent-*` and `use-agent.ts` before this commit is measured; the
  uncovered branches are what this commit adds.

**C2. Refactor: one place decides what draws a statement.**
- `partFor(statement)` replaces the switch and the `drawn` table.
- Steps carry an optional `tool` (ToolKey); `AgentSteps` reads words and icons from
  `tool-words.ts` when it is set. Today no step sets it.
- Agent: not done (2026-12-14, when the plan met the code). The prompt does not list
  the tools; it weaves them into two sentences ("already read for you", "call a tool only
  for"), and two tools share one phrase. Generating that text from `TOOLS` would be
  contrived, and every new tool changes the prompt and needs an eval run anyway. New
  tools are added to the second sentence by hand, in the commit that adds them.
- Every frozen test passes untouched.

**C3. Contract 5: the widget statement** (R2). `WidgetSpec` in Python, the `widget`
kind, examples, the parity test, and Studio drawing `widget` with `<Widget>`. Old
threads (versions 1 to 4) still open: tested with C1's recordings.

**C4. Working states live** (R3, R4, R5). KTD3; Planning; Reading the result; Waiting
for you; the five ends as DoneLine kinds with the tool's icon; one working line, last.
The working line's words in the Agent's purple (`127:244`, R12).

**C5. The search card** (R6, R7). SearchOffer gains `fact`, `value`, `code`, the places
with their phase and cost, `status` and `summary`, and the nothing and failed states.
`AgentSearchCard` gives way to `SearchCard`. "Go on from source n" and "Search from
this" each bring a new card waiting for Search. The journals step reads "not available
yet" until C13.

**C6. The source card and Accept** (R8, R9, R11). KTD4 to KTD6.
- `SourceFound` in the contract; `SourceCard` in the chat.
- Accept posts the bundle as the person; same value posts the citation.
- Undo rejects with "undone".
- Out of date with Compare; Show in History.
- Removed: `actions.propose`, `store_writer.py`, `STORE_CITE_TOKEN`, `AgentFindingCard`,
  and cite findings in the inbox. The `finding` and `proposed` kinds are no longer
  written but stay in the enum, so old threads still draw them.
- The inbox keeps tool proposals.

**C7. Today's results as widgets** (R10, R11).
- A filter becomes Conditions (remove or add a condition; Open in Filters).
- A found set becomes a Table with Select.
- A section read becomes Facts (state and source counts).
- `AgentFilterSet`, `AgentSelectSet` and the found-set rows are retired once no kind
  draws them. Look, zoom and the remaining done lines stay.

**C8. Polish** (R12, R13).
- Motion as #91 had it, with the reduced-motion fade.
- The "(esc to cancel)" contrast is fixed by a Figma token, exported, not silenced.
- Help from the help files: the hand-written help lines move into
  `contract/help-topics.json`, read by the Agent and by the Help dialog alike. Each
  answer links to its topic, which opens Help at that topic. A how-to question is never
  taken as a request.
- Offline cases A2 to A4.

**C9. Count and chart, and gaps** (R15, R16, R21). `count_sections` returns groups by a
fact, by edition or over time, with km and the rule ("km as drawn", "first shown in").
Code picks the block: bars for groups, area over editions, donut for two to four parts
of one whole. Select on a bar. Gaps as a Table with Select. Offline cases E1 and E2.
- Done (2026-12-14), with these changes when the plan met the code:
  - The model names the handle in its answer's refs. An `answer` statement's refs are
    otherwise worked out by code, so a W handle there only says "draw this"; code adds
    the widget statement after the check (`widgets_named` in `nodes/answer.py`). A W
    handle is the worked-out fact's own (`what: "count"`), so no new handle kind.
    Changed the same day (the owner, live: "Which sections have no owner?" came back as
    text alone, the model had not named the handle): every widget the turn's tools built
    is drawn, the named ones first. A told selection of gaps brings its table too.
  - `WidgetSpec` gains `sets` (both sides; contract still 5): the sections behind a bar,
    a part or an action. Studio selects them through the chat's own selection line
    (`AgentFoundSet`), made at once and not reported to the thread, since a pick is not
    a card of it.
  - A gap's table carries Select, so the found set's "Select these n" button is not
    added beside it. Only gaps (`lacking`, or a fact `unknown`) get a table here; every
    other found set stays as it is until C7.
  - "By state" is left to C14: a section in two states would count its whole length in
    each. Over editions keeps the largest value, the others together and Unknown (the
    area block holds three series).
  - Sizes that disagree count by the latest, as the row shows it (`fact-cases.json`).
  - Changed after a live run (the owner, 2026-12-14). "Miles by owner" drew Unknown at
    119,639 beside hairline bars.
    - Built and then backed out the same day: Unknown more than three times the largest
      known bar as one line under the bars. Figma `118:3` (Bar) says Unknown is always
      its own bar, last, never dropped, so it waits for the owner (question below).
    - Known groups are ordered by the measure shown: by length when the chart measures
      km or mi.
  - Seen on the invented world: `lacking: owner` (store's `/missing`) finds 11 where the
    row rule (`owner unknown`, and the count's Unknown bar) finds 12. Not changed here.
  - E1 and E2 need a recorded run; `evals/recorded/` is empty in this worktree, so the
    offline cases are scripted unit tests (`tests/unit/test_counts.py`).
  - `TOOL_CALLS` and `MODEL_CALLS` are unchanged (KTD13's 6 and 8 not set yet).

**C10. Data activity** (R17). `read_history` against store's `/history`: one fact's
changes with what holds now (Timeline); changes per day by kind and person, with the
Agent as itself (Area). Show in History.

**C11. Styling** (R18). KTD9, Legend block, map key, Undo, "Fade every other line".
- Done (2026-12-14), with these changes when the plan met the code:
  - Code reads a colouring from the words, with no model (`view_flow.colour`), as it
    already reads choose, group and hide. `colour_by {fact}` takes the table's group keys
    (owner, operator, size, first and last seen, state, length, pipeline, traced by), so
    it is not `{attribute}`. `colour_set` names its set the way a choose does: section
    ids, a pipeline by id or by name, or the selection. It also carries `colour` and
    `asked` (the person's word for a colour Studio has no token for).
  - A set is drawn in the colour the person asked for. The owner decided on 2026-12-14,
    after a live try: "Colour the Gas Company pipeline red" had drawn it blue, with a
    note, and the owner called that a failure.
    - Red, green, orange, purple and yellow use the state tokens. Blue, navy, slate,
      grey and their shades use chart-2 to chart-5.
    - A set is never drawn in chart-1. That is the selection's blue, and a coloured set
      that was also selected could not be told apart.
    - With no colour named ("colour the Alder pipeline"), the set is purple. A word
      with no token (teal, pink, brown, olive, white) is drawn purple too, and a note
      says so.
    - A selected line the chat coloured keeps its colour inside a selection-blue edge.
    - The legend shows each colour as the filled circle the left list uses.
    - The owner, the same day: the colour shows off the map too. A pipeline's circle in
      the left list takes the chat colour while one colour holds for all its sections.
      When colouring by a fact, a pipeline whose sections fall in two groups keeps its
      own colour.
    - Sections can be named for a colour by code or name. No section has a colour mark
      off the map (Details heading, table row, right panel list), so none was added.
  - The old `style.color` (teal, slate) is no longer sent. It is kept in the contract so
    old threads still read, and Studio still says it cannot colour from it.
  - "Fade every other line" and "Show every line" are part of the same answer, so Undo
    goes back to the map before it. The legend sits under the done line only while that
    line stands. The map key's "Colours from the chat" block shows while any colouring
    is on.
  - A pipeline named in words must match its name or code exactly, as for choose ("the
    Gas Company pipeline" finds "Gas Company"). The help's list of capabilities now names
    counting and colouring, and the frozen help snapshot changed on purpose.

**C12. Map context** (R19). KTD10, the composer chips, and the Agent reading bounds as a
`bbox` for "here".

**C13. Journals** (R20). KTD11.
- `search_journals` returns passages as a Quotes widget.
- `count_mentions` makes a chart whose bars open their passages.
- cite's journals step is live, with "Stop after the journals if they answer".

**C14. Places** (R22). KTD12.
- `places_along` gives a Tick list with "outside data, along the trace" and the
  dataset's name.
- Ticked places go into the search card's Towns, marked as from outside data.
- Places draw on the map for that line only (grey dots and labels, rivers blue-grey)
  while the list is open, and the map key keeps them on.
- `find_by_place` produces filter rows marked from the Agent.
- Worked-out columns: States, Counties, Places along, Rivers crossed, First and last
  edition shown. Each is marked Worked out.
- A section's state comes from its trace.
- Offline case B7.

**C15. Scenarios, evals, docs.**
- Offline cases for R15 to R20.
- `evals/recorded/` committed (AGENTS.md asks for it; missing on `main`).
- `frontend/AGENTS.md`'s redesign note now says the Agent answers with widgets.
- `research/studio-layout.md` R28's finding row is rewritten (Accept), and its
  `agent-scenarios.md` run is added.
- The live re-record and the scenario run on the local store are **paid**: asked for
  first, with the run size, the model and the day's price.

## What tests do not cover

How a chart, the map colours and places look; motion; layout at 440 and 720. These are
checked by hand in the browser on the local store and in Storybook beside the Figma
nodes, before and after, with screenshots on invented data in the PR.

## Acceptance

- [ ] C1's frozen tests pass untouched through C2. Every swap after it says in its
      commit what changed on purpose.
- [ ] Every widget, working state and card shows in the chat on the local store.
- [ ] A finding accepted on its source card is in store, asserted by `cite@...` and
      accepted by the person, and shows that way in History. Undo rejects it.
- [ ] The Agent holds no store write token.
- [ ] Offline cases A2 to A4, E1, E2 and B7 pass, as do the new cases for R15 to R20.
      These prove the plumbing (tools, contract, drawing) with a scripted model.
- [ ] The origin's success criteria (the scenarios pass on the local store) are met in
      C15's run, which is paid and runs only after the owner's yes.
- [ ] Coverage of the changed frontend files is at least 90% of lines and 80% of
      branches, given in Testing.
- [ ] No live model call without the owner's yes for that run.

## Risks

- **Size.** One PR of about 16 commits across the Agent and Studio, by the owner's
  choice. Mitigated by commit-by-commit review and C1's freeze.
- **Stale recordings.** Every tool change makes every recording stale. Re-recording is
  one paid run at the end, asked for first.
- **Tool selection.** Thirteen tools within six calls may pick worse. Measured on the
  offline cases, and on the paid run when approved.
- **`found_by` trust.** A person could name the Agent falsely. Kept visible in the audit
  row; the store PR's reviewer confirms this.
- **Places data.** Licence, size and dates (GNIS has no dates) are checked in the store
  PR before loading. The counties alone give state and county.
- **Corpus.** Staging has one journal, so answers say which journals were searched
  (R21).
- **The 10,000 limit** on `/sections`: fine at ~2,300 sections; it needs paging before
  the network grows.

## Sources

- Origin (local): `docs/brainstorms/2026-12-14-agent-widgets-in-the-chat-requirements.md`.
  Decisions carried: one PR; Accept as one write (Agent found, person accepted); the
  additions taken and refused.
- Workspace `research/studio-agent-analysis.md`, `research/studio-layout.md` (R27 to
  R31), `research/store-api.md`, `research/store-gaps.md`, `research/sources.md`.
- line-age/studio#90, #91 and its plan `2026-12-14-001`; redesign file Agent page
  `118:2` (`118:3`, `121:101`, `127:244`, `132:433`), motion `114:1422`.

## Owner decisions (2026-12-14, at the start of work)

1. KTD4: yes, `found_by` on the person's write.
2. KTD12: GNIS towns and Natural Earth rivers, yes; no fixed 5 km. Store gives
   distances and the Agent decides what is close (a place, a county or a state).
   Rivers matter least.
3. KTD13: yes, 6 tool calls and 8 model calls.
4. Order: the store PR first, then studio from C1.

## Owner questions (carried, not decided here)

1. C15: one paid re-record and scenario run at the end. Its size and cost will be
   stated before it runs.
2. A bars chart where Unknown dwarfs the known groups ("Miles by owner": Unknown
   119,639 beside known bars of 37 and 135). Figma `118:3` keeps Unknown its own bar,
   last, never dropped, so the known bars are hairlines. Should Unknown stand apart as
   one line under the bars, still selectable, with the bars scaled to the known groups?
   It was built and backed out (C9 note).
