---
title: "Studio: History shows what is accepted; proposed claims are decided in Details"
type: feat
status: built (2026-12-18, feat/agent-in-chat, not pushed)
date: 2026-12-18
origin: workspace docs/brainstorms/2026-12-18-history-accepted-only-requirements.md (local)
---

# History shows what is accepted; proposed claims are decided in Details

Figma: redesign file, Screens page, section "Feature: proposals decided in Details; History
shows what is accepted" (`224:1508`): rules card, frames 0, A, B, C, D (board 1) and E
(board 2). Approved by the owner, 2026-12-18.

## Progress (2026-12-18)

All units built on `feat/agent-in-chat`, not pushed: U1 `eaa4f7b`, U2 `3db1603`, U3
`14aa9f6`, U4 `12e0b1f` (refactor) and `dfbe0dc`, U5 `0146dfb`, U6 `b10d8a4`
(refactor) and `de802fe`, U7 with this note. Found on the way:

- The committed `public/fixtures/sample.json` is ahead of `scripts/make-sample-fixture.mjs`
  (it holds claim entries the script does not write): regenerating it would lose them.
  Edited by hand here, and the script kept in step for what this plan changed.
- The sample's History held an invented "The Agent proposed" change; it went, and with it
  the verb from a change's schema.
- `review-scenarios.test.tsx` said "deciding is not built"; it now finds the buttons.
- The Agent's live wording of the filter rule changed ("with a claim waiting for
  review"); `evals/judge.py` reads the new words. No eval was run.
- Not covered by a test: the claim table's pulse while a section's detail is read on
  store's data, and a decision someone else made since (`use-decision`'s "decided"
  path, the inbox's). Not checked in a browser yet.

## Review, 2026-12-19

`ce:review` (five reviewers) on `92cd367..HEAD` and a check by hand on the sample.
Fixed, each in its own commit: nothing found across parallel tools; corrected
proposals and withdrawn values in the Agent's history; a waiting value's words;
Waiting for review unreachable (a foot button, and the Agent's filter lands as it);
the claim table dropping proposals on pipeline-read rows and pulsing forever on a
failed read; buttons staying off after a decision; the sample's pipeline-read rows;
the accepted line in Details (Figma B); a stale place name; a waiting message's view;
picking; the search card's ways on; shared storage, frame, words and counts.
Then, closing what was left (2026-12-19, later):
- The Agent lists the claims waiting one by one (`waiting_claims`), and the system
  prompt says "with a claim waiting for review". What the model sees changed on
  purpose: every recorded eval is stale until the next re-record (owner's yes, with
  its cost); no model was called.
- The Agent counts a section as waiting the way Studio does (store's summary
  `candidates`, cited and with a value), not by `has_candidates` (any candidate).
- Checked by hand on the local store too: the claim table read each section's
  detail; a fact opened from it now opens on the claim to decide (it opened on the
  first accepted one); Accept wrote to store, History said who accepted it and when;
  days are the reader's own (an accept at 00:49 read as the UTC day before). The
  loading frame's mark moves (`data-state="thinking"`); the gate's own opening screen,
  never shown in the app, went.
- Deploy order (F34), fixed: an Agent already deployed refused `view.map_view`
  (its models forbid extra fields). Studio now sends it beside the question, as
  the message's own `map_view`, which an older Agent never reads; the new Agent
  folds it back in. Either may be released first.

## Why

History mixes what is known with what a tool only proposed, and dates a found claim by
when it was found. A proposed claim can be seen in Details but decided nowhere: the
inbox is switched off and Details has no buttons. (see origin: Problem Frame)

Measured on `feat/agent-in-chat` at `92cd367`:

- A person's edit is already accepted at once (`editsBundle`; store accepts a person's
  claim by default). Only tools write candidates.
- `data/history.ts` `claimItems` lists accepted and proposed entries, dated by
  `madeAt`; `linkItems` lists proposed links too. Rejected claims never reach it.
- `acceptedAt` is cut to a day in `data/store/to-network.ts:1068`, so a decision has no
  time.
- Deciding a claim already exists: `Change` `decide-claim` (`data/changes.ts:80`), sent
  as `POST /claims/{id}/reviews` (`reviewClaim`), used only by the switched-off inbox
  (`panels/agent-inbox-item.tsx:239`). On the sample, accept merges the value into the
  claim as "a; b" and keeps no entry of who found or accepted it.
- The Agent's "Who changed one fact" (`agent/src/worked_out/fact_history.py`) draws
  proposed, rejected, accepted, set and replaced entries.
- `needsDecision` (`data/status.ts:91`) counts proposed ends and memberships as well as
  claims. The filter is `needsDecisionOnly` ("Proposals waiting", `filters.ts:119`), set
  by the URL and the Agent (`view-change.ts:322`); the table's filter card shows it as
  a "has a proposal waiting" row (`derive.ts:1000`).
- Details opens a fact through the store (`openCitation(sectionId, attribute)`).

## Requirements (from the origin)

R1 History: accepted claims and confirmed links only. R2 A found-and-accepted claim is one
entry on the day it was accepted, with who found it and when under it. R3 A hand edit
stays "set". R4 The same for the Agent's timeline widget. R5 Accept and Reject on each
proposed claim in Details. R6 Accept: cited, value updates, into History; Reject: leaves
Details, never in History. R7 Accept never replaces; overlaps or two sizes get the mark.
R8 "Proposals waiting" renamed "Waiting for review". R8a While it is on, the table is one
row per claim waiting, nothing decided there, a click opens Details at the fact. R9 A
typed value is accepted at once.

## Key decisions

- KTD1. Deciding reuses `decide-claim`, unchanged on store. No new write. The inbox's
  error handling is the pattern (an error in place, the buttons work again).
- KTD2. Who may decide: anyone Studio lets edit (a signed-in team member, Local
  developer, the sample). Store already refuses a review from a pipeline token.
- KTD3. No Undo after Accept or Reject, as with a correction: store has no way to take
  a review back. The toast says what was done ("Accepted 18 in for Diameter.").
- KTD4. History's line for an accepted find: "<who accepted> accepted <fact> on
  <thing>", the value, then "Found by <tool>, <day>" and its sources. Store's names stay
  as today (a person's name in the record; "You" only for this visit's own lines).
- KTD5. `acceptedAt` keeps store's full time, so the line shows its time (frame D).
  Older data with no review time: the line falls back to the day the claim was made.
- KTD6. "Waiting for review" means a claim waits (the owner, 2026-12-18: claims only).
  The filter keeps its key (`needsDecisionOnly`, its URL word, the Agent's
  `proposal_waiting`); its words change, and its test becomes "a claim of the section's
  own is proposed" (`values` with `proposals > 0`). A section waiting only on a proposed
  link (pipeline, end, cut) no longer passes; those stay in Details and the Proposed end
  filter. `needsDecision` elsewhere (status counts, marks) is not changed here.
- KTD7. The claim table is its own component beside `section-table.tsx`, chosen by
  the drawer while the filter is on. Group and Columns are off in it; rows are oldest
  first. Values come from the sections' detail (`useSectionDetail`, 200 a request);
  until read, the row shows the section and fact and the rest pulses.
- KTD8. On the sample, deciding writes explicit `entries` for the claim (derived ones
  made explicit, then the proposal becomes an accepted entry with `acceptedBy: "You"`
  and the time), so History, Details and the mark read the sample as they read store.
- KTD9. The Agent's widget keeps its contract (version 5): it stops producing
  `proposed` and `rejected`, and an accepted find is one `accepted` entry at the review's
  time whose `what` ends "found by cite, 3 Dec". "What holds now" is unchanged.

## Units (one PR, a commit each)

On `feat/agent-in-chat`, in line-age/studio#92 (the owner, 2026-12-18), a commit per
unit; #92's description gains a section for it.

- U1. History, accepted only (R1 to R3, KTD4, KTD5). `data/history.ts`: `claimItems`
  skips proposed entries; an entry with `foundBy` and `acceptedBy` becomes verb
  "accepted", who the acceptor, at `acceptedAt`, with a `found` line; `linkItems` skips
  proposed links. `timeline-entry.tsx`: a `found` line in place of `accepted`.
  `to-network.ts`: keep `acceptedAt` whole; `shortDay` reads it. Tests:
  `history.test.tsx` (the proposed case turns into "never shows a proposed claim or
  link"; an accepted find on the acceptance day with "Found by"; a hand edit "set"; no
  review time falls back), `to-network` payload test, story for the entry's found line.
- U2. Agent widget (R4, KTD9). `fact_history.py` `_changes`: no proposed or rejected
  entries; an accepted find is one entry. Tests: `test_fact_history.py` cases rewritten
  to the rule; contract test stays green.
- U3. Sample decisions (KTD8). `data/changes.ts` `applyChange` `decide-claim`: explicit
  entries, accepted entry with who and when; value from `facts.ts`'s rule (latest, or
  every owner), not "a; b". Tests: `changes.test.ts` accept keeps both entries and marks
  two sizes; reject drops the proposal only. Freeze first: the inbox's sample tests that
  decide a claim run unchanged until this commit, and the ones whose words change are
  named in the commit.
- U4. Accept and Reject in Details (R5 to R7, KTD1 to KTD3). `claims-block.tsx`: a
  proposed entry, open, ends with Accept and Reject (Button primary and outline, Figma
  `224:1508` A); hidden for an inherited claim. `section-details.tsx` and
  `pipeline-details.tsx` pass a `decide` per entry building `ProposalAt` (owner, id,
  attribute, index) and calling `change()`. Saving: both off, "Saving"; failure: the
  reason under them, buttons back (`messageWords`). After: store is read again; the
  row's value, its mark and "n proposed" follow. Tests: RTL on the sample (accept: the
  claim reads Cited, History shows "accepted"; reject: gone from Details, not in History;
  two sizes get the mark; owners that follow each other do not; a failed write says so
  and keeps the buttons); stories for ClaimsBlock with a proposal open, saving, failed.
- U5. The filter: claims only, and its words (R8, KTD6). `filters.ts` chip "Waiting for review", hint "Only
  sections with a claim waiting for a person."; the table filter row's words; Help
  words (`help/steps.ts`) if it names the filter. The Agent's words for it
  (`view-change.ts` line and the Agent's filter catalogue description) say the same.
  Tests: the filter-behaviour row and the chip.
- U6. The claim table (R8a, KTD7). `table/waiting-table.tsx`: bar "Claims
  waiting n" with the filter chip; columns Section, Fact, Now, Proposed (StatusWord
  proposed), Source, Found by; a click calls `setClicked` and `openCitation` (Details at
  the fact; nothing selected). `table-drawer.tsx` picks it while `needsDecisionOnly` is
  on; other filters still narrow the sections. Tests: RTL on the sample (rows per claim,
  two of one section are two rows, a decided claim leaves and the count drops, a click
  opens Details at that fact, other filters narrow it); stories for loading and empty
  ("Nothing waiting for review.").
- U7. Docs. `frontend/AGENTS.md` (History, Details deciding, the filter, the claim
  table), `docs/design-system.md` if a part is added, `research/store-api.md` untouched.
  Workspace `research/studio-layout.md` change log line.

## Verification

- `pnpm check` (frontend) and `agent/scripts/check` before pushing; coverage of the
  changed files, lines and branches, in the PR.
- By hand on the sample in the browser: frames A to E against Figma `224:1508`; on the
  local store, one cite finding proposed, accepted, seen in History with its time.
- No paid run. No live eval.

## Not covered by tests

The look against Figma, the pulse while a row's detail loads, a toast's timing.

## Risks

- On the local store the waiting items today are proposed links, so
  with KTD6 the filter finds no section there until cite proposes a claim: the empty
  table ("Nothing waiting for review.") is what a person sees first.
- The filter's meaning narrows (links leave it); a link saved before with it on reads
  claims only. Said in the PR.
- Older accepted claims have no review time in store's answer for reviews made before
  reviews kept one; KTD5's fallback covers them.

## Open questions (owner)

1. Accept from the table someday, or only ever in Details? (Sketch E: only in Details.)

Decided 2026-12-18: claims only (KTD6); in #92, not a PR of its own.

## Sources

- Origin: workspace `docs/brainstorms/2026-12-18-history-accepted-only-requirements.md`
  (local). Carried: History accepted only; proposals decided in Details; accept never
  replaces; the filter renamed and turning the table into claim rows; no set in the left
  list.
- Code: `data/history.ts`, `data/changes.ts:80`, `data/store/write.ts:313`,
  `data/store/to-network.ts:1059`, `screens/studio/details/claims-block.tsx`,
  `screens/studio/filters.ts:119`, `data/status.ts:91`,
  `agent/src/worked_out/fact_history.py:106`.
- Store: `POST /claims/{id}/reviews`, `GET /features` reviews (workspace
  `research/store-api.md`).
