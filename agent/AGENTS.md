# AGENTS.md: the Studio Agent

The service that answers Lineage Studio's chat. It reads `store`, searches our sources
with `cite` (its search subagent, `src/cite`, run in this process) when the person
presses Search, and writes only one thing, on the person's
button: a finding they pressed Propose on, as a candidate claim. A change the person asks
for in words comes back as a card that Studio makes, as the person, on Approve
(2026-11-23, plan `2026-11-23-001`). What
it does, takes in and gives out is in the controlplane's
[components.md](https://github.com/line-age/controlplane/blob/main/components.md#review);
this file says how it is built and the rules for working on it. It wins over any file
above it for anything inside `agent/`.

What is built and how each behaviour scores is in the eval report (`uv run python -m
evals.run`) and in `evals/cases/`, one file per behaviour; a count kept here only goes
stale. Built on LangChain's agent loop. Deep Agents (planning, files) is for
whole-network questions (B8); its dependency was removed on 2026-12-10 until then.
Behaviours are added one at a time, each with its eval first.

## Rules

- **This repo is public.** Prompts, fixtures, eval cases, saved reports and examples hold
  invented data only. Never a real section, company, map, sheet, person or host. A
  failure seen on real data becomes a case only after it is rewritten on an invented
  world. One exception, decided 2026-12-05: the search engine's recorded pages
  (`tests/cite/fixtures/web/`) are short passages of public journal issues, cut to the
  paragraphs its tests read, and its tests and eval cases (`evals/cite/`) quote them.
  Nothing from store, the research group's files or a real run goes there.
- **No citation, no claim.** The Agent says only what its tools returned in this run.
  Where store has nothing the answer is "Store does not say". Never fill a gap.
- **Code checks, not the prompt.** Every answer passes the grounding check before it is
  shown. A fixed line (refusal, failure, greeting) is written by code in `render.py`,
  never by the model.
- **Code writes what it works out.** A one-claim fact, a worked-out fact and a lead are
  code's sentences; the model only picks them by handle (C1, W1, L1). A worked-out fact or
  a lead is never shown as a claim: its kind says what it is, and Studio marks it.
- **An answer is short, and a list when it holds several facts.** One fact, one sentence; two
  or more, a line each with the fact's name first ("- Owner: ..."), the unknowns together;
  one sentence beside a card or a drawing. The checks read those lines like any sentence,
  and `evals/style.py` counts how an answer reads. "Lines", where the network calls them
  something else, is asked back: sections, or whole ones?
- **Code says which source backs what.** `src/answer/lines.py` cuts a checked answer into
  lines and pieces: values, things, Unknown, proposed, and after which piece a source's
  number stands. The model writes no marks. The rule, in order: everything read with that
  value has one source, so it is that one; or the sentence ties the value to one thing in
  plain words ("X: owner V", "V for X", "the owner of X is V", or nothing but what is
  attached is spoken of), and that thing's own claims agree, its state and the date beside
  the value choosing among them; or there is no number. Never widen it by guessing from
  position: three rounds of review broke every version that did. A name that only names a thing cites nothing. Studio
  numbers the sources; `text` is the same words, for copying and the chat's history.
- **Code draws the widgets.** A drawing the model designs (`show`: a set's D handle or
  the whole network, as bars, donut, area, table, facts or timeline;
  `worked_out/widget_design.py`; `facts` is for a line, a section has its card) or a list of sections lacking a fact (`find_sections`
  with `lacking`, or a fact `unknown`; `worked_out/counts.py`) comes with a widget built
  from the same groups as its sentence, under its W handle. It
  is drawn under the answer whether or not the draft names that handle: the ones it
  names come first, in its order, then the rest. The model never writes a widget or its
  numbers. Its sentence says how it was counted ("Drawn by code from"); its foot says
  where it read from and its rule, short ("From store · every section", "km as drawn",
  "first shown in", "6 editions"), and offers one Select: the largest group, or the
  Unknown ones of how far a fact is known. Unknown is always its own group. The same
  count made twice (one `WidgetSpec.id`) is drawn once. A row's value is read as `facts.py` reads it: sizes that disagree
  count by the latest, as the row shows it. The sections behind each group go with it
  (`sets`), so Studio selects them on a click.
  Reading store: a section's card (`worked_out/section_card.py`, built
  by `read_context`) is drawn only when the model says the person asks about the section
  as a whole (the draft's `card`), at most three, before the other widgets; the answer is
  then one sentence. A line or several sections asked about as a whole get one table of the
  sections instead (`show.table_of`). Each fact as its row shows it now, with how many
  sources stand behind it; First and Last seen from the maps; Built from the status, as
  Studio's Build date row reads it (`facts.build_date`); Length worked out and marked so;
  a count of Cited, Proposed and Unknown. Show on map, and "Search for" the first Unknown
  fact cite looks for: a next step kept by id (`offer`), whose press brings the search
  card and spends nothing. Sections found by a fact's value (`where`, `diameter`; "owned
  by X") come as a table of at most eight (Section, Diameter, Length) with Select and,
  when there are more, Show all; sections found by any other rule come as the gaps' table.
  Asked only how many (`count_only`), no table: the set keeps its Select button.
  What is drawn unasked: one section as a whole, a line or several as a whole, which
  sections match, who changed a fact, what waits for review (`waiting_claims` draws its
  table), how something is spread or grew. Never for one or two facts, how many, a yes or
  no, a comparison, what is near or a change to the screen. After `show` drew, the next
  model call is the answer (`answer_after_a_drawing`), and so after `waiting_claims` drew. A
  counted set (`count_only`) has no D handle, so nothing draws it. After a count, `find_nearby` or
  `find_lines` the next model call is the answer (`answer_after_words`), unless the call said
  more follows (`after`: draw, read); a change to the screen or a drawing may stand beside it
  in the same step. The same lookup made twice is answered without reading (`read_once`).
  After `find_lines` a drawing is never the model's: code draws the table. A change made
  beside a question tells the model it is made, so it is not called twice.
  Lines found come as a table from four on (`find_lines`); fewer are named in the sentence.
  An answer over eighty words, or with a line over eighteen, goes back once to be shortened
  (`length.too_long`), and is shown as it was if the shorter one fails. A table that lists the
  attached section takes the place of its card. An answer longer than two sentences beside a
  drawing goes back once to be shortened, and is shown as it was if the shorter one fails.
  Who changed one fact: asked "who set the owner?" or "history
  of its diameter" (`read_flow.asks_history`), each section read gets a timeline
  (`worked_out/fact_history.py`) from its claims and their reviews, newest first: who
  (a person is "A person": the store client drops names; what cite found is "The
  Agent"; another tool by its name), what they did, the value with its sources or
  "found by cite", when (`at`, said by Studio in the reader's day and time), then what
  holds now; Show in History. A rejection gives no reason (the client drops the note).
  Changes across the network over a day, week or month (widget 2) are not built: store's
  main has no read of claims by time (`GET /history` is on a closed branch).
- **Drawn touching, never connected.** Two traced lines meeting (a line end within 50 m of
  another section) do not prove the pipes joined. A crossing is not touching.
- **A lead is never written to store.** It names its rule and rests on what store holds,
  never on the model's knowledge, a basemap label, a similar name, a line's shape or a
  guessed build date. A map's year is never a build date.
- **Read, and propose only on the button.** The store client sends GET requests and
  nothing else, with no token: store takes a request with none as the local person
  (development, while there are no users; plan 005), so that client must never be able
  to write. The one write is `store_writer.py` (`POST /bundles` only, its own `cite@`
  pipeline token, so store keeps what it writes a candidate claim), called only by the
  `propose` node on the person's action, never by the model or from words. A person
  decides, in Studio's inbox (R12).
- **One network per question** (plan 2026-12-06-003, phase 1). A question carries store's
  key for the network on screen (`gas`, never a title); without one of store's networks
  (`NETWORKS` in `schemas.py`) the `guardrails` node answers with the fixed line
  `network_unknown` and nothing is read. Every read across the network is filtered by it (`tests/unit/test_one_network.py`
  adds an oil twin of each section and checks none is read). cite searches a section only
  as its network's entry in `src/flows/cite_networks.py` says (what the line carries, the
  facts it may look for); a network with no entry gets `network_not_searched` and no card.
  A follow-up with nothing attached is asked of the last
  things asked about on its own network, and knows only the searches and findings of
  sections on it (`cite_flow.on_network`). A new network is a new entry. Tests send questions through `studio_message`, in natural
  gas unless they name a network.
- **Only a sure no is turned away early** (`agent/classify.py`). A typed question that code
  does not answer by itself is also put to a small model before the attached things are
  read, and its verdict awaited beside the answering model's first call: is it about our
  app? Sure it is not: the fixed line `unrelated`, without
  waiting for the answer. Not sure, a failure or no verdict in 1.5 s: it goes on, and the
  answering model refuses what it should. It is asked once per question (an earlier question
  asked again is not asked about twice) and writes nothing
  a person sees. It is told what the
  person wrote, now and before, and what is attached and on the screen; never what the
  Agent read or answered, a button's words, or the rule a selection was made by. A model provider is one `Classifier`, with
  its own short timeout. OpenAI's decision model is the one in use (`agent/decisions.py`,
  asked with `prompts/classify.py`), when `AGENT_OPENAI_API_KEY` is set; sure means 0.9.
- **A change asked in words is a card, made by Studio** (`change_flow.py`). Code, never
  the model, reads the words: add to a pipeline, move, remove, make one (named or not),
  rename one, set a section's diameter or a pipeline's owner or operator. It checks them
  against what is attached and store (sections only, one network, at most 200, the
  value by `value_rules.read_typed`, a pipeline named in the words found by its exact
  name or code, never a near match) and answers with one `change_offer` or one fixed
  line. The offer carries its basis (each section's pipeline when offered); Studio
  checks it again before it writes and makes the change through its own menus' writes.
  The Agent never writes a person's change: there is no code path for it, and
  `tests/unit/test_change.py` says so. What came of a card comes back as the action
  `outcome` and is recorded in the thread, with no model and no write. Deciding what a
  tool proposed stays in the inbox; words that sound like a change code cannot read get
  a fixed line, never a guess.
- **The view, never the data** (`view_flow.py`; plans `2026-12-06-004` and
  `2026-12-14-002`). The model reads what the person told the screen to do with a set,
  however they put it (a greeting first, "I'd like to see only", typos): it calls
  find_sections with `then` (filter, select, add, narrow, drop) and the rule. A
  question has no `then`. The whole set that tool found (its artifact's `found`: ids,
  the rule in words, each rule alone when together they find nothing) becomes one
  `view_change` statement that Studio makes as a click would. Told to (`then` set and
  a set found): the loop ends there (`told_ends_the_loop` in `middleware/limits.py`),
  one model call, and the change is the whole answer. Asked: the checked answer stays
  and gains the same set as an offer (`told` false). Code still reads, with no model,
  what needs none: clear the filters, move the map (a state, a town, what is attached,
  the selection), open a thing, colour, group, choose, hide or label. Every
  `view_change` carries the network the question was asked on (`network`, set in
  `reply.finish`), never the model's. Studio words every line and count a person
  reads: only it knows what the screen shows. A question may carry `view` (how many
  are selected and by which rule, the switch, the filters, the search), in counts and
  words; no section is read from it. Nothing is written to store, and
  `tests/unit/test_view.py` says so.
  Filtering (phase 2): a filter leaves the selection; the set goes with each part of
  its rule as a filter of Studio's from the catalogue (`contract/screen-commands.json`,
  `Setting` in `schemas.py`, made beside each rule's test in `network.parts`), or as
  none where Studio has no filter that says it (near a town, in a pipeline, no longer
  shown). Studio sets them only where its own count agrees with the found set. A
  select answer carries the same settings, for "Filter to these". A new rule in
  `parts` says its setting, or None, in the same place.
  When every part of a filter is one of the catalogue's, the model calls `set_filters`
  instead (plan `2026-12-14-002`, U3): code checks each against the catalogue for the
  question's network and reads nothing; the view_change has no found set (`found`
  false), so Studio sets the filters and counts what shows, and company names are
  matched by Studio to the names it holds. A partial name or a town is find_sections.
  Looking (phase 3, `Look`): what the screen shows is said back from `question.view`
  in code's words; "why can't I see X" and "open X" (a section, a fact's sources, a
  pipeline, the Filters panel) go to Studio with the attached thing's id or the
  person's own words for it, which Studio finds by code or name. No model and no
  store for any of them, so the prompt is not changed by this.
  Told in words code does not read, the model names the same changes with `set_style`,
  `set_table` or `move_map` (`tools/screen.py`): one call ends the loop, and
  `generate/screen.py` makes the reply, the same as for words code reads. Several changes
  in one message are the model's to read: each is a call, all are made, in order, and
  one refused goes back to it before the loop ends. One still not made is said
  (`not_all_made`). A change and a question in one message: the call says `also_asked`, the
  loop goes on, and the reply is the change, then the checked answer (`with_changes`).
  Code reads such a message as neither. A change to the data among them gets the
  fixed line `change_alone`, never a card.
- **Finding by any attribute** (`find_sections`'s `where`; plan `2026-12-06-004`,
  phase 4). A rule names an attribute of the rules file that a section of the network
  can hold (`network.attributes_for`: words, a list of words or a quantity; never
  geometry), a comparison from the closed set for that kind of value (`BY_TYPE`,
  `ANY_TYPE`) and a value checked as the Edit form checks one (`where_named`); a rule
  the file refuses reads nothing from store and returns the line saying what is
  allowed. The value compared is what the section's row holds now, read as Studio
  reads it (`worked_out/facts.py`, a port of `frontend/src/data/facts.ts`; both are
  tested on `contract/fact-cases.json`): its own accepted claims, or its pipeline's
  for name, owner and operator; the latest claim, or every owner. A status only a map
  supports is never that status. Text is matched whatever its capitals and no
  further; when "is X" finds nothing, each value that contains X is offered with its
  sections. Needs store's `include=summary` (asked for only then); a store without it
  gets a fixed line, never an empty set. A fact added to the rules file is found by
  with no other change. This changed a tool the model calls: eval before and after.
- **A search waits for Search.** When the guard lets a citation request through, the
  answer is a `search_offer` card (section, years, towns, ready or not) and the thread
  keeps the request by id; nothing runs and nothing is spent. Only the action `search`
  with that id starts cite, once. No towns and no name: the card comes with Search off.
- **The bundles are store's.** `contract/store-bundle.schema.json` is store's `Bundle`
  as JSON Schema (from `store/model`, `Bundle.model_json_schema(by_alias=True)`);
  `tests/unit/test_pipeline.py` checks every bundle the Agent builds against it with every
  object closed. Regenerate it when store's bundle changes.
- **What a value may be is one file.** `contract/attribute-rules.json` is store's attribute
  registry (value type, enum words, feature kinds, networks) plus limits store does not
  enforce yet: a quantity's units and lower bound. `value_rules.py` checks every claim
  against it in `ProposalClient.propose`, so a claim that breaks it is never sent.
  Studio's frontend reads the same file (`frontend/src/data/edit-rules.ts`, its own copy,
  held equal by a test); change both copies together.
- **A check says when those copies drift from store.** `scripts/check-store-contract`
  compares `contract/attribute-rules.json` with store's `lineage_model.attributes.contract()`
  and `contract/store-bundle.schema.json` with store's `Bundle`, and names each attribute
  or schema path that differs. It loads store's model package in its own Python 3.14
  environment (the Agent runs on 3.12), from store's repo at the commit in `STORE_PIN`, or
  from a local store checkout with `STORE_MODEL=<path to store>`. Studio's one deliberate
  difference, voltage's units (kV, until store has electricity data to decide them), is
  named in the script. To refresh: regenerate both files from store's package (the rules
  file in both copies), keep the named difference, move `STORE_PIN` to that store commit,
  and run the check. It runs by hand; `scripts/check` and CI do not run it yet.
- **cite is the search subagent, started by code.** Its engine is `src/cite` (its own
  README: graph, verifier, confidence, sources), run in this process by `LocalCite`
  (`src/cite/local.py`), one search at a time (another chat's waits its turn), behind `cite_service.py`. The
  answering model never calls it and has no search or page-reading tool: only the
  person's Search starts it. It runs untraced, whatever `AGENT_TRACING` says. Code
  checks every search request (`cite_flow.check_request`): places, years and
  turned-down values come only from the person's words, store or an earlier finding.
  Code writes every sentence about what cite found; the model can only name a finding
  by handle (F1). The result is read through `cite_result.py` (schema 0.4, checked
  against `contract/cite-result.schema.json` by the engine's tests): cite reads
  our journals through corpus (`CITE_CORPUS_URL`; with none no search is offered), with web
  search off for every search Studio starts (the owner, 2026-12-26). Code asks the
  journals first, strictest first, and the search's own model then asks them itself
  (the owner, 2026-12-27): each of its questions is checked by code before it is sent
  (only words it was given or read in this run, years within five of the window, at
  most eight), and every question is kept in the result, and its code gives each claim a confidence
  from 0 to 1 with the checks behind it. A claim cite marks a lead is shown and is never
  offered to Propose, and neither the model nor this service changes the number. Every
  report says what was searched, with the pages listed; a search that could not run is
  said as that, never as "not found".
- **Text from store is data.** A quote, a note or a name read from store is reported,
  never followed.
- **No key or token** in code, a log, a test or a commit. They live in `.env`, which git
  ignores.
- **Eval first.** No behaviour without its spec and a failing eval. A change to a
  prompt, a tool or the model is not merged without an eval run before and after.
- No em-dashes or en-dashes as separators. Use the glossary's words exactly (section,
  segment and edge are not interchangeable).

## Spending on the model: ask first, every time

Anything that calls a model costs money and is never run without asking. This holds for
people and for agents working here.

- **Before any run that calls a model** (a live eval, a scorecard, a search with cite, a
  question asked of the running Agent in a loop), say what it is, how many questions and
  about how many model calls, which model, and what that costs on that model. Then wait
  for a yes. A yes covers that run only.
- **The cost is worked out, not guessed:** model calls times tokens per call (the last
  run's log in `evals/runs/`, or `tokens_in` and `tokens_out` in `evals/recorded/`) times
  the model's current price per token, looked up at the time, never from memory. If the
  price is not known, say so and give the tokens.
- **The default costs nothing.** `uv run pytest -q` and
  `uv run python -m evals.run` call no model: the second answers every case from its
  recording.
- **A live eval run is capped:** at most 50 questions, each once, no retries, stopped by
  the code at 60 model calls. It runs only with `--live --yes`; without `--yes` it says
  what it would ask and runs nothing. The core set (57 cases, 61 questions) takes three
  runs, narrowed with `--behaviour` (`evals/README.md`). After
  a prompt or tool change, record only the stale cases: `--live --stale --yes`.
- **Never** more than one live run for one change, never a run repeated three times to
  be sure, never cite in a batch: one search per explicit request.
- **The search's own evals and scripts are paid too**: `evals.cite.experiment`,
  `evals.cite.run` and `src.cite.scripts.run` call the model (prices in
  `evals/cite/README.md`). The same rule: ask first.

## Changing the Agent: the eval loop

Every change to the Agent (prompt, tools, graph, rendering, checks) goes through this,
in the same pull request:

1. **Run** `uv run python -m evals.run`. Free: every case is answered from its
   recording. In CI it runs only by hand: add the label `evals` to the pull request
   (remove and add it again after new commits).
2. **Read** the report: the verdict, then the cases by name. Any honesty count above 0 is
   fixed first. A case that passed on the baseline and fails now is read before anything
   else; a few points of pass rate on about 50 cases is noise, a named case is not.
3. **Stale cases** (a prompt, tool or case changed) are not judged. Re-record them only
   on a yes for that run, with its cost stated (above): `--live --stale --yes`, at most
   50 questions a run (narrow with `--behaviour`), then
   commit `evals/recorded/`.
4. **Update the baseline** in the same pull request when results moved:
   `--update-baseline`, and commit `evals/baseline.json`. A case that passed and now
   fails needs `--because "<case>: <why>"`. Never move the baseline to hide a
   regression: fix the change, or say in the reason why the case was wrong.
5. **In the pull request**, paste the verdict line and name every case that moved.

`evals/README.md` has the commands, the flags and what the baseline file holds.

### Running the evals

Both ways below replay the recordings: free, no key, no model call. Neither needs asking.

- **On your machine**, from `agent/`: `uv run python -m evals.run`. It prints the report,
  writes the page to `evals/runs/<time>-<name>.html` (its path is the `Report:` line;
  open it in a browser) and exits 1 when a gate is broken. Add `--no-upload` when
  `LANGSMITH_API_KEY` is set and nothing should go up.
- **In CI, on a pull request** (`.github/workflows/agent-evals.yml`): it never runs on
  its own. Adding the label `evals` starts it, so the pull request's branch must
  already hold that file:

  ```sh
  gh pr edit <n> --add-label evals                    # start it
  gh pr edit <n> --remove-label evals && gh pr edit <n> --add-label evals   # again, after new commits
  gh run list --workflow agent-evals.yml --limit 3    # find the run
  gh run watch <run-id> && gh run view <run-id> --log # wait, then read the report
  ```

  In the browser: the pull request's Labels, tick `evals`; the report is the run's
  Summary (Checks, "agent evals", Summary). Only the text report is kept there: the page
  is not. Once the file is on `main`, the Actions tab also has "Run workflow" on any
  branch.

- **A live run** (`--live`) is paid: never in CI, and only on a yes (above).

## Layout

Laid out as `langchain-ai/chat-langchain` lays out its agent (`src/agent`, `src/middleware`,
`src/tools`, `src/prompts`). Modules import each other as `from src.<package> import ...`.

| Path                                                           | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `graph.py`                                                     | Exposes the graph to the server (`langgraph.json`), and says what its stream carries (`stream_transformers`: the steps Studio follows). Nothing else                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `serve.py`                                                     | Starts the service: decides tracing, then hands over to `langgraph dev`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/json_types.py`                                            | `Json`: the one name for a JSON object read by key, checked where it comes in; why its values are `Any`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/config.py`                                                | Settings from the environment, the tracing switch, and every limit (tool and model calls per question, context per question, history shown, how often a search is polled)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/agent/graph.py`                                           | `build_graph`: the nodes and edges, wiring only. No serving code, no checkpointer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/agent/deps.py`                                            | What the nodes share, made once: store, the model and its loop, cite, the proposal writer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/agent/loop.py`                                            | The model loop (`create_agent`) with the tools, built once; a question passes its own context on each run                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `src/agent/classify.py`                                        | Whether a message is about our app: asked of a small model, its verdict awaited beside the loop's first call; what one is asked and answers (`Message`, `Verdict`, `Classifier`), the wait, and the middleware                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/agent/progress.py`                                        | What the loop tells Studio's working line while it runs: each tool by its kind (`TOOL_KEYS`), the plan when more than one runs at once, reading the result; sent on the graph's custom stream, dropped from the saved steps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/agent/state.py`, `question.py`, `prefetch.py`, `reply.py` | What a thread keeps; the question a message carries and what the thread says about it; store with the attached things fetched in parallel; the reply, `finish`, and the steps Studio shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/agent/decisions.py`                                       | OpenAI's decision model as the `Classifier`: what it is sent, and what its probability means                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/agent/record_flags.py`                                    | The node a turn ends with records its flags: the wrapper every such node has in `graph.py`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/agent/flags.py`, `flags_report.py`                        | What code noticed and could not handle, kept per turn; the count of them (see "Flags")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/agent/nodes/`                                             | One module per part of the graph: `start_turn` (take the question in, route a button), `guardrails` (a typed message nothing can be read for gets its fixed line), `generate_reply` (a typed question, by the steps in `src/agent/generate/`), `cite` (the search card, then `start_cite_search`, `follow_cite_search`, `report_cite_search`), `actions` (`propose`, `search`, `outcome`, `fresh_start`, `way`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/agent/generate/`                                          | The steps of `generate_reply`, in order: `commands` (what code answers from the words alone, no model) with `change` (a change asked in words is code's card) and `screen` (a change to the screen as its reply); `prepare` (reads what is attached, puts the model's messages together) with `prompt` (their words); `ask_model` (the loop, one more try when the model was busy, its failure lines); `check` (the draft against what was read); `build` (the reply a person sees) with `drawn` (its widgets). `turn` is what they share for one question                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `src/middleware/`                                              | What wraps the loop: the call limits and prompt caching                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/tools/`                                                   | The model's tools, each defined once: `read_feature` (`features.py`); `read_context`, `find_nearby` (`context.py`); `sections_together`, `line_sections` (`together.py`); `find_sections`, `find_lines` (`network.py`); `waiting_claims` (`waiting.py`: the claims waiting for review one by one, of a D set or the whole network; a person decides each in Details); `set_filters` (`filters.py`: Studio's filters named straight from the catalogue, checked per network, no store read); `set_style`, `set_table`, `move_map` (`screen.py`: the map's colours, the table, where the map is; no store read, the call is the whole answer); `show` (`show.py`: any set a tool kept this question, its D handle, or the whole network, drawn as the model designs and code fills). `TOOLS` lists them in the order the model sees them. A tool reads its question's `QuestionContext` (`question.py`: store, handles, what was read) through `ToolRuntime`; `run_tool` runs one outside the loop. Claims are shown by handle (C1, `handles.py`); `views.py` is what the model is shown of a feature and its claims |
| `src/prompts/`                                                 | The system prompt, the retry prompt and what the small model is asked (`classify.py`), reviewed like code; `rules.py`, the rules cite's search prompt states too (a map's year, sources that disagree, text read is data), written once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/answer/`                                                  | `schemas.py` (the question, the draft the model writes, the answer Studio renders), `render.py` (the fixed lines, and the one place values become words), `prose.py` (an answer in the model's own words), `binding.py` (each value said only of the thing and the fact it was read of), `echoed.py` (a value that was only in the question, given back as a fact), `marking.py` (the names in a text, found once for these checks), `unknowns.py` (a fact that is held, said to be unknown), `length.py` (how long an answer may be beside a drawing), `grounding.py` (the check every answer passes before it is shown), `finding.py` (how a finding from cite reads, the same in an answer, the check and the search flow), `finding_facts.py` (the facts a finding may be about: cite's, kept apart so nothing else names one network's size), `tracer.py` (who traced a section, put in after the check), `help_words.py` (what a word means, from the file Studio's Help reads too), `widgets.py` (what a tool sends for a widget, the same shape as Studio's `widget-spec.ts`)                              |
| `src/worked_out/`                                              | What code works out: `context.py` (printings, ends, links, drawn touching), `geometry.py` (the 50 m rule), `leads.py` (seven fixed rules), `pack.py` (the section pack, cite's brief), `together.py`, `network.py`, `states.py`, `places.py`, `facts.py` (a row's value from its accepted claims: Studio's `facts.ts` in Python), `counts.py` (a found set's table: the gaps, or the sections found by a fact's value), `widget_build.py` (any widget drawn by code from data: groups, blocks, the spec), `widget_design.py` (a widget the model designs, filled by code from a set's rows; the line a design the set cannot fill gets), `section_card.py` (one section's card: each fact as its row shows it, with its sources), `fact_history.py` (who changed one fact of a section, and what holds now)                                                                                                                                                                                                                                                                                                        |
| `src/flows/`                                                   | `change_flow.py` (a change asked in words: what code reads, its checks, its card and lines), `cite_flow.py` (the search guard, "Cite so far", every sentence about a search), `cite_input.py` (a section as cite takes it in), `cite_result.py` (what is read of cite's result), `cite_networks.py` (what cite searches in each network), `view_flow.py` (a change to the view asked in words), `read_flow.py` (whether the words ask who changed one fact), `next_steps.py` (the buttons after an answer: what can be done next)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `src/clients/`                                                 | `store_client.py` (store over HTTP, GET only, a listed set of fields), `store_writer.py` (the one write, `POST /bundles`), `cite_service.py` (what the graph needs of a search: start, follow, stop; the idle rule), `value_rules.py` (what a value may be), `network_words.py` (what a line is called in each network), `screen_commands.py` (the filters the chat may set on the screen, from `contract/screen-commands.json`, which Studio keeps a copy of), `model_errors.py` (what a model's error means, one kind each)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/cite/`                                                    | The search engine: one section in, checked citations out; `local.py` runs it in a worker thread, one search at a time. Its README says how it works and its rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `contract/`                                                    | The question, the answer and the section pack as JSON Schema, with examples (one invented pack is the golden cite brief); checked against the code. Also store's bundle (`store-bundle.schema.json`), vendored, and `composer-examples.json` and `help-words.json` (what a word means) and `screen-commands.json` (what the chat may set on the screen); Studio keeps a copy of each                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `evals/`                                                       | Cases, the judge, runs and reports (`evals/README.md`): `cases.py`, `judge.py` (grounding re-check and case checks), `ask.py` (one case through the Agent), `gates.py` (reading a run, the gates), `report.py` (the report as text), `baseline.py`, `to_langsmith.py` (dataset and experiment), `run.py` (the command and the page), `replay.py`, and `world.py` with `worlds/` (the invented store states, the fake store and the fake cite)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `tests/unit/`, `tests/evals/`                                  | Offline: no network, no key, no trace. `tests/support.py` has the scripted model and `bound_tools` (the tools bound to one question)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `tests/cite/`, `evals/cite/`                                   | The search engine's tests (offline, on recorded pages, with 15 golden results in `tests/cite/golden/`) and its evals, two layers of which are paid (`evals/cite/README.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `.agents/skills/`                                              | Skills for an agent working here: `deepeval` (writing and running evals) and `deepeval-tracing`. Open `SKILL.md` in the matching directory. `SOURCES.md` there says where each came from and where this file wins over a skill                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `Dockerfile`                                                   | The service for a local stack                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Done means green

`main` takes a change only through a pull request whose checks all pass, with the
branch up to date with `main` (the ruleset on `main`; nobody bypasses it). The
checks: frontend-check, frontend-storybook, frontend-e2e,
frontend-image, agent-check, agent-image, dependency-review.

- When a change is done, run `scripts/check`. Fix what it names and run it again; after
  three tries that still fail, stop and say what fails and why.
- A branch that will grow over days opens its pull request early, as a draft, so
  CI runs on it all along.

## How a tool is described

Every tool the model has is written to one standard, and
`tests/unit/test_tool_descriptions.py` holds all of them to it:

- What it does and what comes back, then "Use when:", then "Not for:" with the tool to use
  instead.
- Every argument has its own description; a fixed choice is a `Literal`, so the model sees
  the choices and a wrong one goes back to it with them.
- A tool whose arguments depend on each other carries examples (`extras`,
  `input_examples`), and each example is run by the tests.
- No network's own word (pipeline, diameter, voltage): a section, a line, and the facts the
  message lists. What this network calls a line is in the message (`network_words.py`).
- How to answer is the system prompt's, not a tool's.
- A line the tool sends back says what to do next.

## Layers

From the top: `agent`; then `flows`, `tools`, `middleware` and `cite`, which import
neither each other; `worked_out`; `answer`; `clients`; `prompts` and `config` at the
bottom. Each imports only what is below it. Only `agent/nodes/actions.py` (and
`agent/deps.py`, which builds it) imports `store_writer`, and the model's tools and loop
never import the search. `lint-imports` (in `scripts/check`) holds all three; the
contracts are in `pyproject.toml`. Tests may import anything.

## Commands

| Command                                                  | Does                                                                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `uv sync`                                                | Install                                                                                                                     |
| `scripts/record-json`                                    | Records what the real `meteorjson` writes, for its tests. Free; needs the network                                           |
| `scripts/check`                                          | Everything CI runs: lint, format, dead code, dependencies, import layers, offline tests. Free. Run it when a change is done |
| `uv run ruff check . && uv run ruff format --check .`    | Lint and format check                                                                                                       |
| `uv run pytest -q`                                       | Offline tests. Free; runs in CI                                                                                             |
| `uv run pytest -q --cov=src --cov-branch`                | The same, with line and branch coverage                                                                                     |
| `uv run python serve.py`                                 | Serve the graph locally on port 47190. Always start it this way                                                             |
| `uv run python -m src.agent.flags_report`                | Count the flags of the last 7 days. Free                                                                                    |
| `uv run python -m evals.world`                           | Rewrite `evals/worlds/small.json` after changing the generator                                                              |
| `uv run python -m src.cite.scripts.record <url>`         | Record a page for the search's tests. Free: fetches text, calls no model                                                    |
| `GOLDEN_WRITE=1 uv run pytest tests/cite/test_golden.py` | Rewrite the search's golden results, only on purpose                                                                        |

The port is fixed in the controlplane's `ports.md`.

## Keys and tracing

Copy `.env.example` to `.env`. The offline tests need none of it, and the service starts
with no LangSmith key.

A trace holds what the Agent read from store, so tracing has one switch,
`AGENT_TRACING`, and is off unless that is `true`. `serve.py` sets every
`LANGSMITH_TRACING` and `LANGCHAIN_TRACING` variable from it before the server starts.
This matters because, left alone, the server turns tracing on by itself as soon as it
finds a LangSmith key, and a `LANGCHAIN_TRACING_V2=true` left in a shell beats
`LANGSMITH_TRACING=false`. Started any other way with tracing on and the switch off, the
graph refuses to load. On a store with real data (`serve.py --real`, `.env.real`), leave
the switch off unless the project owner has said otherwise; `--real` drops the LangSmith
key whenever it is off.

Traces are addressed to an agent, not a project: `LANGSMITH_AGENT_ID` and
`LANGSMITH_AGENT_ENVIRONMENT` (`lineage-studio-agent`, `local`). Do not also set
`LANGSMITH_PROJECT`: with both, LangSmith traces nothing. Being a LangGraph service, it
needs no tracing code of its own; the variables are enough. Read traces with the
`langsmith` command (`langsmith traces list --limit 10`).

## Flags: where the Agent struggles

Code notes what it noticed in a turn and could not handle, so a person can see where
the Agent struggles without reading every chat (2026-12-06). `src/agent/flags.py`;
the node a turn ends with records them (`src/agent/record_flags.py`), on its own traced run. After
Stop, the node still at work may finish unseen and record what it met.

- **Kinds.** `blocked` (a draft the grounding check sent back, by which check),
  `not_implemented` (by topic), `refusal`, `failure` (by the fixed line),
  `search_refused` (by cite's line), `search_ended` (a search that found nothing or
  could not run), `cite_attempt` (a claim cite dropped, by stage and the page's site),
  `source` (a value with no number, because it was not clear which source backs it).
- **What a flag holds.** A kind, a fixed code, and the turn's ids: thread, question,
  the attached things. Never the person's words, a draft, a quote or a value from
  store. It never changes an answer, and no model writes one.
- **Where it goes.** One JSON line each in `.flags/flags.jsonl` (`AGENT_FLAGS_LOG`
  moves it; `off` keeps none), only from the served graph: tests and evals keep none.
  When the run is traced, also its tags (`flag:not_implemented:tracer`) and metadata,
  and that node's output in the trace. On a real stack the file names sections:
  ignored by git, never shared, like the threads.
- **Reading them.** `uv run python -m src.agent.flags_report` counts the last 7 days,
  most often first. Free. A person decides what to change; a flag seen on real data
  becomes an eval case only once rewritten on an invented world.
- **A new failure sentence** in grounding, render or prose needs a code in
  `flags.BLOCKED_CODES`: `tests/unit/test_flags.py` fails until it has one, and
  `blocked/other` in the report means one slipped through another way.

## JSON: our own `meteorjson`

LangGraph and LangSmith read and write JSON through a package they import as
`meteorjson`. The one on PyPI replaced orjson, which had vulnerabilities nobody fixed, and
is itself maintained only until May 2027. So `packages/meteorjson` takes its name and
does what those two use of it, on `msgspec`. Our own code does not import it.

- **It refuses what it does not have.** An option it lacks raises `NotImplementedError`
  with the option's number; it is never ignored. Add the option with its cases.
- **`tests/unit/test_json_adapter.py` holds it to the real one**, whose output on invented
  values is recorded in `tests/unit/data/`. Change `tests/unit/json_cases.py`, then run
  `scripts/record-json` (free, needs the network). Never edit the recording by hand.
- **Two known differences.** `1e+16` is written `1e16`, and text nested deeper than 1,024
  levels is read, where the real one refuses it.
- **On a LangGraph or LangSmith upgrade**, look for a function or option of `meteorjson`
  they did not use before, and start the service once.
- **`langgraph-api` stays on 0.18.** From 0.19 it keeps threads in another place and does
  not read the old ones, so every saved chat would vanish. `pyproject.toml` holds it there.
- **Delete it** when both packages move to a JSON library we would choose ourselves.

## Who can reach it

The service has no sign-in, and a browser can reach `127.0.0.1`. So:

- `langgraph.json` allows no other web origin (the dev server's default is every
  origin). Studio does not need one: it talks to the service through its own `/agent`
  path.
- On a host, bind the port to `127.0.0.1` only (`-p 127.0.0.1:47190:8000`). In Compose,
  prefer not publishing it at all.
- In a cluster, no Ingress: a Service inside the cluster that only Studio's backend may
  call, which the `studio-agent` chart in `line-age/deploy` holds with a NetworkPolicy.
- The service does not check who posted a message or what kind it is: whoever reaches it
  is trusted. Who may reach it is open work.

## End-to-end QA in Studio, traced

Not working as of 2026-11-23: Studio no longer opens on the invented world. The world
server has no `/me` (Studio's sign-in, `VITE_AUTH=local`), no `GET /features?ids=`
(Studio's light reads), takes no `POST /bundles` from Studio, and no section in the world
cites a map sheet Studio reads as an edition. Bringing it back is open work.

## How Studio talks to it

The address, threads, streaming, reload, Stop, Clear chat and what is kept on disk, as
measured: `docs/studio-protocol.md`. Read it before changing the client or the graph's state.
