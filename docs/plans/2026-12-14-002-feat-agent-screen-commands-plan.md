---
title: "Studio Agent: the model reads a screen command; Studio filters with what it has"
type: feat
status: built (2026-12-14, feat/agent-in-chat a4923b9 to 731e6dc, not pushed); live eval and browser check wait for the owner
date: 2026-12-14
---

# Studio Agent: the model reads a screen command; Studio filters with what it has

## Why

A person wrote "Hi there, can you filter only <company> on the map". The Agent answered
"I can't filter the map itself" and took 9.4 s.

Measured on one traced question, local stack, 2026-12-14 (one case, not an average):

| | |
| --- | --- |
| Time | 9.4 s |
| Model calls | 3 (3.4 s, 1.0 s, 1.4 s) |
| Store reads | 2, each the whole section list, about 1.7 s each |
| Cost | $0.033; 84% is the first call writing 10,083 prompt tokens to the cache |

Causes, read in the code on `origin/main` at `1bd014f`:

- `read_intent` (`agent/src/flows/view_flow.py`) matches opening words. A greeting
  defeats it, so the message is treated as a question and the model is never told it may
  filter.
- Untold, the model ran a second search (operator) to be thorough.
- With a command recognised, the model is still called once more for a sentence code
  throws away.
- Each `find_sections` reads every section from store; Studio already holds them.
- "owner contains" maps to no filter; only "owner is" maps to `company`.

People write in natural language, not commands (the owner, 2026-12-14). The model, not
word matching, says what the person wants done; code checks it; Studio does it.

## Requirements

- C1. A filter or select request is recognised however it is phrased (greeting first,
  "I'd like to see only", "just the ... ones").
- C2. A plain question never moves the screen; it gets the button, as today.
- C3. The model may set only what the catalogue lists. Anything else is refused by code
  with a fixed line.
- C4. A filter request sets Studio's existing filters. No new filter, no new control.
- C5. A filter request whose every part is a catalogue filter costs one model call and
  no store read.
- C6. Undo, the sentence Studio words, and the outcome recorded in the thread work as
  today.
- C7. Changes to data are untouched: still code's patterns and the Approve card.
- C8. Every command is in one network: the one on screen when the question was asked.
  Code sets it from the question, never the model. A command is never made on another
  network's screen.

## Key decisions

- KTD1. The model picks the command, in the call it already makes. No separate
  classifying call.
- KTD2. One catalogue file says what the chat may set on the screen. Both sides read
  it, as `attribute-rules.json` is shared (`agent/contract/`, copied to
  `frontend/src/data/`, kept in step by a test).
- KTD3. The channel stays: typed statements in the answer, Studio makes the change,
  reports the outcome. No event bus.
- KTD4. Patterns stay for what needs no model: clear the filters, zoom, open a thing.
  The select and filter patterns go once the evals show the model does as well.
- KTD6. The network is not the model's to choose. The question carries it (as today:
  without one the question is refused), the tools read it from the question's context,
  and the command says which network it was made for.
- KTD5. A wrong guess may move the selection or the filters (one click to undo). It may
  never write.

## Units

Built on `feat/agent-in-chat` (line-age/studio#92), commits in this order (the owner,
2026-12-14: "everything here in the same pr we need to cleanup as well"). Already on that
branch: the greeting strip (d5f949e) and the never-say-cannot rule (e227317); U2 replaces
the greeting strip and `note_for`'s command note, and the cleanup removes what the model
now does.

Decided for building (the owner gave the branch and the cleanup; the rest are the plan's
defaults, still open to the owner): direct settings skip the found-set check and Studio
matches a company's words to the names it holds (Q1, Q2); Company stays whole names, a
partial word goes through `find_sections` with `then: "filter"` (Q4); the select and
filter patterns are deleted in U2 (Q5, cleanup); prompt cache stays at 5 minutes (Q6);
this plan is enough, no research file (Q8).

### U0. Freeze (tests only)

- Measure line and branch coverage of `agent/src/flows/view_flow.py`,
  `agent/src/agent/nodes/answer.py` (the view part) and
  `frontend/src/screens/studio/view-change.ts`. Add what is missing.
- Through the real entry points: the answer node with a scripted model
  (`agent/tests/unit/test_view.py`); in the frontend, the chat panel with a
  `view_change` statement arriving (RTL, invented sample).
- Cases: told to filter, told to select / add / narrow / drop, a question with a found
  set (button only), a rule with no filter, clear, zoom, open.
- No application code changes.

### U1. Refactor: one catalogue (point 3)

- New `agent/contract/screen-commands.json`: the nine filters the chat may set (state,
  first_shown, pipeline, lacking, proposal_waiting, diameter, proposed_end, length,
  company), each with its value type, the comparisons it can say and the networks it
  applies to (`networks`, as `attribute-rules.json` has it: diameter is the size filter
  of gas, an electricity network has voltage).
- `Setting.filter` (`agent/src/answer/schemas.py`), `WhereRule.setting`
  (`agent/src/worked_out/network.py`) and `planFilters`
  (`frontend/.../view-change.ts`) read it instead of their own lists.
- Copy in `frontend/src/data/`; extend `agent/tests/unit/test_contract.py` so a stale
  copy fails.
- Verify: every U0 test passes untouched. Commit line starts "Refactor:".

### U2. The model says what to do with a found set (point 1)

- `find_sections` gains `then`: `filter`, `select`, `add`, `narrow`, `drop`, or empty for
  a question. Its description says when each applies, with examples in varied wording.
- `answer.py`: the intent is `then` from the tool call; `read_intent` is asked only for
  clear, zoom and open. With `then` set and a set found, code builds the `view_change`
  and ends the loop: no further model call.
- System prompt: drop the note `note_for` adds for a recognised command; one rule in
  its place ("told to change what the screen shows: call find_sections once with
  `then`; never say you cannot").
- Remove `_FILTER` and `_VERBS` (KTD4), after the evals below.
- Network (C8): `find_sections` keeps reading only the question's network from its
  context, as today. `ViewChange` gains `network`, set by code. Studio makes a command
  only when it names the network on screen; otherwise the card reads that the network
  changed and nothing moves. Today nothing carries it: Studio makes the change on
  whatever network is shown when the answer arrives.
- Tests: scripted model with `then` in each kind; `then` empty stays a button; `then`
  with a change to data in the words still goes to the change card; prompt rules test
  (`test_prompt_rules.py`, `test_tool_descriptions.py`).
- Expected (estimate, not measured): 1 model call, 1 store read, about 5 s.

### U3. Studio filters without a store read (point 2)

- New tool `set_filters(settings)`: each setting one of the catalogue's filters with its
  value. Code checks it against the catalogue (C3) and returns the `view_change` with
  `filter: "set"` directly; no `store.sections`.
- Network (C8): the tool has no network argument. Code takes it from the question,
  offers and accepts only the catalogue's filters for that network, and stamps it on
  the `view_change`. This matters more here than in U2: with no found set, the section
  ids no longer tie the command to a network.
- The model uses it when every part of the request is a catalogue filter; otherwise
  `find_sections` with `then: "filter"` (near a town, a fact compared in a way no filter
  says).
- Frontend: `planFilters` and `sayFilters` as they are. Two changes, both depend on the
  open questions: the "leaves exactly the found set" check is skipped when the
  statement carries no found set; a company value is matched to the names Studio holds.
- Tests: agent unit (valid, unknown filter, bad value, a filter of another network
  refused); RTL: a command for another network than the one shown is not made; RTL: settings arrive, the
  Filters panel shows them, the line reads Studio's count, Undo puts the filters back.
- Expected (estimate): 1 model call, no store read, 3 to 3.5 s.

### U4. Smaller wins (point 4)

- 4a. Keep the section list for the length of one question (`QuestionContext`), so a
  second `find_sections` in a turn does not read store again. Test: two calls, one
  request counted.
- 4b. Shorten `find_sections`'s description (4,471 characters of 10,900 for all tools)
  now that `set_filters` carries the filter cases. Report prompt tokens before and
  after. `test_tool_descriptions.py` guards what must stay.
- 4c. Dropped (2026-12-14). The model writes a JSON draft that code checks and grounds
  before Studio shows it ("Only an answer the service checked is shown"); streaming it
  would show unchecked text, and the told path (U2, U3) has no second call left to stream.
  Open for the owner: a "Writing the answer" progress line while the draft arrives (small,
  keeps the rule).
- Not in this plan: a different model for picking the command (the model was settled on
  2026-11-24).

## Verification

- Offline, free: `agent/scripts/check`; `pnpm check` in the Playwright image; replayed
  evals.
- New eval cases, written before U2: about 30 phrasings, half commands (with greetings,
  indirect wording, typos), half questions that must not move the screen (C1, C2).
- Live run of those cases: needs the owner's yes, with the count of model calls and the
  price looked up that day.
- By hand in the browser, before and after: the filter lands in the Filters panel, the
  map and the table narrow, Undo restores.
- Tests cannot freeze: timing. Re-measure the same question on the local stack and put
  the numbers in the pull request.

## Risks

- The model sets `then` on a question. Guard: the eval's question half; KTD5 bounds the
  harm.
- Prompt and tool changes shift other answers. Guard: the replayed evals, then the live
  scorecard (asked for first).
- Without the found-set check, a filter could mean something the person did not ask.
  Guard: the model can only name a catalogue filter and Studio's own filter does the
  work.

## Unresolved questions

1. Drop Studio's "leaves exactly the found set" check for settings the model names
   directly? (U3 needs it.)
2. Company name: Studio matches the person's words to the names it holds (fast), or the
   Agent keeps one store read to verify it (about 5 s)?
3. Several companies fit the words: what line does the person read? Its words are the
   owner's.
4. Does the Company filter learn "contains", or stay whole names only?
5. Delete the select and filter patterns (KTD4), or keep them as a free fast path?
6. Prompt cache: stay at 5 minutes, or one hour? Depends on how long reviewers pause
   between questions; not measured.
7. Budget for the live eval run of the new cases.
8. A command arriving after the person switched network: a card that says so, or
   dropped silently? Its words are the owner's.
9. Does this need a `research/` file with its own requirement numbers, or is this plan
   enough for one pull request?
