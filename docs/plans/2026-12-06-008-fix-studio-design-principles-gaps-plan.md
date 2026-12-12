---
title: "Studio: close the gaps against the seven design principles"
type: fix
status: active
date: 2026-12-06
origin: docs/plans/2026-12-06-005-feat-studio-storybook-every-component-plan.md (phase 3 review, findings by principle)
---

# Studio: close the gaps against the seven design principles

Goal: every principle in `studio/frontend/docs/design-system.md` ("Principles") held by a
pattern or a check, not by care. Fix the instance, then the system that let it happen.
Branch `feat/better-answers` (shared with another session: commit only own files; test
in a worktree when its work is mid-way). IDs are plan 005's findings.

Rules for every step: failing test or measuring story first; `Refactor:` commits apart;
screenshots re-approved in Docker and looked at; guide updated in the same commit when a
rule changes; the plan 005 "By principle" list struck through as items land.

## Phase 1: fixes that need no decision (code)

| # | Principle | Fix | Test |
| --- | --- | --- | --- |
| 1.1 | Accessibility, Proximity | Pipeline row chevron a real disclosure: button, `aria-expanded`, ArrowRight/Left (B6) | RTL: keyboard opens and closes it |
| 1.2 | Hierarchy | Code beside "Unknown name" in list rows, mono, as the right panel heading (B8) | RTL: two Unknown rows tell apart by name |
| 1.3 | Visibility | Map fit pads by side panels' widths; refit when right panel opens (B5) | Unit on the padding sum; browser check 1728 and 1280 |
| 1.4 | Consistency | Selection bar for every selection, a link's `?p=` too (B20) | RTL: open with `?p=`, bar shows |
| 1.5 | Progressive disclosure | Unknown row with nothing proposed: open fact window ("No source yet", Edit, Ask) or no hover (B19). Default: open the window | RTL: click opens it |
| 1.6 | Recognition | Source pill shows its kind; "Open source" when a URL (B21) | Story states |
| 1.7 | Consistency | Edit pipeline footer words and dot/Reset as Edit sections (B15); Make pipeline rows code and name (B16) | Stories |
| 1.8 | Copy | "3 matches", "No matches" (B22); placeholders "Find an edition…" pattern (B24); status values worded via `evidence.ts` (B30); period apart from name (B38) | RTL text |
| 1.9 | Noise | "Originally" only once changed (B26); one "Mixed" (B27); no badge on Ask button (B29) | Stories |
| 1.10 | Accessibility | Region names = headings (B31); sort button name (B32); tool palette after top-right controls in DOM (B37) | RTL roles, tab order test |
| 1.11 | Alignment | FoundSet gap and note style per Figma (A18); ModalFooter summary `type-ui-xs`, wraps (A16); map labels clear of controls (B33); tour hint under the bar (B34) | Screenshots |

## Phase 2: patterns, so the next screen gets it right (code, then Figma)

| # | Principle | Pattern | Where |
| --- | --- | --- | --- |
| 2.1 | Consistency | `EmptyState` part: one sentence per kind (no matches, nothing here yet, not offered), words from one file | `src/components/empty-state.tsx`, stories; replaces 3 wordings |
| 2.2 | Consistency | Window action rule: verb plus count when it acts on more than one ("Save", "Update 4 sections"), in `EditModalFooter` | `edit-modal.tsx`; guide "Words" |
| 2.3 | Consistency | Search field placeholder: "Find a <thing>…" from the network's words | `network-words.ts`, guide |
| 2.4 | Progressive disclosure | `Disclosure` row behaviour (chevron, keys, `aria-expanded`) shared by pipeline row and tree item | `src/components/`, stories with play |
| 2.5 | Feedback | "Nothing opens" rule: a row with hover must open something; enforced in `AttributeRow`/`TreeItem` props (no hover without `onOpen`) | Type-level, story |
| 2.6 | Accessibility | `MenuTrigger` (right click, menu key, Shift+F10, optional visible "More" button) as one part; map and rows use it | From `add-to-agent.tsx` |

## Phase 3: checks, so it cannot drift back

| # | Principle | Check |
| --- | --- | --- |
| 3.1 | Consistency | Guard test: empty-state sentences only from `EmptyState`'s words file |
| 3.2 | Accessibility | Guard: every `Button size="icon*"` has `aria-label` (scan, like the design-rules guard) |
| 3.3 | Accessibility | Story at 200% zoom (viewport 864x500) of the Studio screen; axe reflow rules on |
| 3.4 | Alignment | Stories that measure edges for each window type (field rule, footer, header), as Invalid does |
| 3.5 | Consistency | Figma sync check script (read only): names, variants vs props, story links (plan 005 phase 4) |
| 3.6 | Motion | Guard: `duration-*` only 100, 150, 200 (or motion tokens after 4.3) |

## Phase 4: owner decisions, then code and Figma

| # | Principle | Decision | Then |
| --- | --- | --- | --- |
| 4.1 | Contrast, Accessibility | Darken `ring` and `border`/`input`/`selected` to 3:1 in Figma | `tokens:build`, every screenshot re-approved |
| 4.2 | Hierarchy | "4/6 done" back in list rows (B7) | Row and Figma `ListRow` |
| 4.3 | Consistency | Motion as Figma variables and tokens | `tokens.css`, guard 3.6 reads them |
| 4.4 | User control | Deciding proposals while the inbox is off (B3); untick keeps pipeline open (B4) | Per decision |
| 4.5 | Accessibility | 200% zoom layout: one side panel at a time below a width (B11) | Layout, story 3.3 |
| 4.6 | Consistency | Basemap state lines not dashed (B12); removal mark in Pick (B13) | Map style, Figma |
| 4.7 | Proximity | One place for a pipeline's facts and a section's (B6 placement) | Panels |
| 4.8 | Error prevention | Geometry out of Edit (B14); Make pipeline hidden for one whole pipeline (B17); edition row menu (B18); proposed pipelines in Move (B28); zero filter choices (B36); store in the Agent's words (B39); "pipeline's" mark (B40); status bar (B41) | Per decision |
| 4.9 | Hierarchy | Rail active look: blue tint or grey chip (A9); TreeItem trailing (A3); "More" button (A4) | Part, Figma |

## Phase 5: Figma (plan 005 phase 4, after the named version)

Library promotions, A1 to A33, F1 to F7; frames bound to the scale; the seven principles
on the Cover page with the status legend.

## Order

1.1 to 1.4 (high value, keyboard and orientation), then 2.6 and 2.4 (they absorb 1.1),
then the rest of phase 1, phase 2, phase 3. Phase 4 asked as one list to the owner now;
each answer becomes its own step. Phase 5 when Figma can be written.

## Done when

Every row of the guide's "Principles" table has an empty "Open" column or only owner
items; checks 3.1 to 3.6 in `pnpm check`; `pnpm check`, visual and e2e green.

## Decisions (2026-12-07)

- 1.5: open the fact window. 2.6: keyboard only (no visible "More"; stays 4.9/A4).
- Commit on `feat/better-answers`, own files only. (2026-12-09: moved to its own branch, `feature/design-principles`; `feat/better-answers` goes to `main` first, then this branch is rebased onto `main`.) This session: phases 1 to 3; 3.3 as
  `a11y todo` until 4.5; phase 4 goes to the owner as one list.

## Decisions (2026-12-12, phase 4, first four)

- 4.1: darken `ring`, `border`, `input` and `selected` to 3:1, in Figma first, then `tokens:build`
  and every screenshot approved again. Narrowed the same day, once measured: `selected` at 3:1
  (`#7493ac`) leaves a selected row's muted text at 1.4:1 (2.8:1 today), and WCAG 1.4.11 asks
  3:1 of a control's boundary, not of a divider. So: `ring` `#3c9bb5` and `input` `#7493ac` at
  3:1; `border` (dividers) stays; `selected` stays light (the ticked box marks the row) and a
  selected row's muted text turns `strong-foreground` to pass 4.5:1.
- 4.2: "4/6 done" comes back at the right of a pipeline row (code and Figma `ListRow`).
- 4.5: below a width, one side panel at a time; `e2e/zoom.spec.ts` loses its `test.fail`.
- 4.6 (B12): basemap state lines solid and light, so a dash means only one thing on the map.
  B13 (removal mark in Pick) not asked yet.

## Decisions (2026-12-12, second round)

- B4 (4.4): unticking a pipeline's last section keeps the pipeline open in the right panel,
  every box empty; reading is not selecting. A section's menu gains "Select only this".
- B13 (4.6): in Pick, a section that will be removed is faint red (`destructive`), never
  dashed; red already means removing.
- Status words on a selected row (found in 4.1): the selected fill becomes a light blue
  tint (as `blue/faint`), so state colours keep 4.5:1; the ticked box still marks it.
- B3 (4.4): asked back how proposals are made (tools to store; cite's Propose in the
  chat; the inbox that decides is off since 2026-11-22). Open.

## Decisions (2026-12-12, third round)

- B3 (4.4): deciding stays off (the owner, 2026-11-22), so Studio stops promising it:
  "Needs your decision" becomes "Proposals waiting" until a decision path exists.
  Done: code, tests, guide and AGENTS.md, and 23 labels in Figma's Studio page.
- A9 (4.9): the rail's active item is the grey chip, as in code; Figma's RailItem follows.
- B6 (4.7): a pipeline's own facts show at the top of the right panel, above its
  sections, when the pipeline is chosen; the left list is a list only.
  Done: Figma board K in section 42 (`784:31139`) and ListRow's Chevron off by default.
  The panel shows a "Pipeline" block (`PipelineClaims`, group "Claims about …") when one
  pipeline is chosen; not with several. PipelineRow lost its chevron and the room it
  kept; the store lost `openPipelineIds`; `useOpenPipeline` only selects.
  Seen in the app (dev server, chrome-devtools). Found there: that browser reports
  `hover: none`, where Tailwind's hover never applies, so the ⋮ now shows always where
  nothing can hover (it was "coarse pointer" only). Found by e2e: the panel swap's focus
  handoff took the first button, now a hidden ⋮; it takes the first that takes focus.
- A4 (4.9): a ghost "more" (⋮) button at a row's right on hover and focus opens its menu.
  Done: `MoreButton` on PipelineRow, TreeItem and AttributeRow (the search-hit rows have
  none); Figma ListRow `651:28422` gains a `More` property (TreeItem and AttributeRow
  had it). At rest it takes no room, so a narrow claim's value is not cut; on hover the
  trailing text moves over, as in Figma's TreeItem. A9 done too: Figma RailItem `61:83`
  active and pressed are `sidebar-accent`.

## Unresolved questions (answered above)

1. 1.5 default: open the fact window for an Unknown row, or remove its hover?
2. 2.6 visible "More" button on rows: wanted (Figma has it), or keyboard only?
3. Phase 4 list: ask the owner all at once, or only 4.1 to 4.4 first?
4. 3.3 zoom story: block `pnpm check` on it before 4.5 is decided, or `todo` until then?
5. Split this into its own PR, or keep it in `feat/better-answers`?

## Progress (branch `feature/design-principles`, off `feat/better-answers` at `1bd014f`)

Commit ids below are from before the rebase onto `main` (2026-12-11); find them by subject.

- [x] 1.1 + 2.4 Disclosure part; left list is a tree (owner 2026-12-07: "make the list a tree"); `1bd014f` refactor, `a3522ce` change
- [x] 1.2 code beside Unknown name, `259fa36`
- [x] 1.3 not reproduced: Calder Valley fits with 96 px each side at 1728 and 1280 (sample, measured from zoom and bounds); panels sit beside the map box, refit on panel open exists. No change.
- [x] 1.4 bar for every selection (store rule `agentBarShown`), `240987a`
- [x] 1.5 Unknown with nothing proposed opens its window ("No source yet", Ask), `244937b`
- [x] 1.6 source pill names its kind, "Open source" with a URL, `768cb67`
- [x] 1.7 Edit pipeline: dot, Reset, footer names the change; Make pipeline rows code and name; `49f3193` refactor, `c133ed6` change
- [x] 1.8 match counts and "Find a <thing>…" through one function (also most of 2.3), `1d1752a`; status in words (`statusWords` in `evidence.ts`, display only), `cd98ad0`; period apart from the value, `d99cef5`; at the left list's 300 px that cut every owner name ("Alder …", "Ye…"), so a period that does not fit goes under the value
- [x] 1.9 Originally only once changed `393f416`; Mixed once `d5af12f`; one plain "Ask the Agent about this" `a93f91a`
- [x] 1.10 panels named Network, Agent, Selection `e29fdeb`; sort button name `c7b2e81`; Tab reaches the top-right controls before the tools `4b6413c`
- [x] 1.11 A16: the footer summary wraps in `ui/xs`, and the form is `min-w-0`, so a long summary no longer pushes Make pipeline 40 px past its edge (story EditModal/Long Summary). B33: no change; the map controls are already solid (`bg-background`), so a label under them is hidden, not drawn over, and Mapbox cannot keep labels out of a screen area without moving the camera. A18 skipped: the redesign of Figma sections 33 and 36 builds FoundSet. B34 waits for the redesign.

### Where we stopped (2026-12-11)

- Phase 3 begun ahead of phase 2 (it needs no Figma): 3.2 icon-buttons guard (TypeScript
  parser; render-prop hosts count), 3.4 EditModal/Edges story (with Invalid and Long
  Summary: field rule, footer, header), 3.6 duration rule in the design-rules guard
  (LoadBar allowed). Each proved by a planted break. Left: 3.5 (Figma sync script, needs a Figma token).
- 3.3 done as an e2e test, not a story: no story renders the whole screen (it needs the
  map). `e2e/zoom.spec.ts` at 864x500 with a pipeline chosen measures no sideways scroll
  and one side panel; it fails today (Network and Selection both open, the map a ~140 px
  sliver) and is marked `test.fail` until 4.5. axe has no reflow rule, so none is on.
- 2.5 done in code (nothing to draw): AttributeRow `onOpen`, hover only with it; a
  pipeline's own facts no longer light up for nothing.
- 2.1, 2.2 and 3.1 done (2026-12-11), drawn first in Figma section 41 (`744:30600`;
  boards G and H). `EmptyState` and `empty-words.ts`: no matches repeats what was typed
  everywhere (list, Move, Attach, filter choices, and the Sections window, which said
  nothing); nothing yet and not offered from the same file; `empty-words.guard.test.ts`
  fails a sentence of these kinds written anywhere else (two allowed, with why). Actions:
  "Save changes" to "Save", one section "Move"/"Add". The Figma writes had been stuck
  behind the mscp-builds cache hook (`use_figma` served from cache by file); patched
  locally so it always goes live.

- 4.5 done (2026-12-12): under rail + both panels + a 400 px map (1125 px) one side panel
  shows, the one asked for last (`useNarrow`, `useFront` in `studio-screen.tsx`; the left
  panel context counts `asked`). `e2e/zoom.spec.ts` passes without `test.fail` and walks
  the rail: Network in front, back behind, a new choice brings the Selection back.
  Review before merge (2026-12-12) found three faults, fixed: the tour went by `open`, so
  stepping back past its borrowed selection left the list behind (the context now says
  `shown` and `rightShown`); a tick, Space or range in the list swapped to the Selection
  and dropped focus (the list calls `keep()`; a swap moves focus to the panel in front);
  the fact window's other facts still left an Unknown with nothing proposed unclickable
  (1.5). Each proved by a test that fails on the code before.
  Built before it was drawn (against this plan's rule); drawn after in Figma section 42
  (`765:30971`, board I): before, Selection in front, Network in front, at 864 x 500.

- 4.1 done (2026-12-12), as narrowed: Figma primitives `gray/control` `#7493ac` and
  `teal/focus` `#3c9bb5` (3:1 on white and `gray/faint`), `input` and `ring` alias them,
  the `focus/ring` effect is `#3c9bb5`; `alpha/focus` is unused now. `tokens.css` built from
  them. A selected row and a menu's target turn `--muted-foreground` to `strong-foreground`
  (PipelineRow, TreeItem), so their stories run axe again. `contrast.guard.test.ts` holds
  3:1 (planted with the old values). 203 screenshots changed: every one checked by
  machine (same size; changed pixels darker, except the Pick bar's ring, solid now on a
  dark bar), a sample looked at. Found, not changed: status words on a selected row are
  under 4.5 (Unknown 3.35:1, Cited 3.06:1, `primary` 2.85:1); the owner decides.
- Second round done (2026-12-12). Selected fill: Figma primitives `blue/selected`
  `#f0f4fe` and `blue/selected-hover` `#edf2fd`; `selected` and `selected-hover` alias them;
  stories "Selected, unknown name" and "Selected, cited" fail axe on the old grey. B4: the
  store keeps the right panel's reading (`reading`, `keptReading`, `panelHolds`) while the
  selection is the one its own boxes left; `usePanelGroups` lists those groups, the header
  box has three states, a section's menu has "Select only this"; tests fail on the old
  code. B13: Figma `map/removed` (red/base) and board J in section 42 (`776:30972`); Pick
  draws a section it will remove in `map-removed` at 0.5. Not seen rendered (no token).
  "Select only this" added to Figma's menu E3 (`472:17496`). The two pressed toggles
  (follow the map, table) used `bg-selected` and went near white with it: they take the
  rail's `accent` chip now. Found: the screenshot test's default per-pixel tolerance let
  `#f0f4fe` to `#e0e7eb` pass as the same, so a subtle token change can keep an old
  approved image; the two were deleted and made again. Not changed (all 515 baselines).
- 4.6 (B12) done (2026-12-12): on map load the light style's `admin-1-boundary` is drawn
  solid (`[1, 0]`) at 0.6 opacity (`map-basemap.ts`, unit test on a stand-in map). Not seen
  rendered: no Mapbox token on this machine, and e2e runs without one; look once with a
  token. Figma draws no basemap state lines, so nothing to change there. B13 still open.
- 4.2 done (2026-12-12): a pipeline row says "4/6 done" again ("4 of 6 sections done" in
  its title), in words, not mono; a group in none keeps its size, a proposed one its score.
  Figma: section 35's `ListRow` (`651:28422`) has a Progress property, default "4/6 done",
  in `ui/xs`.

- Branch rebased onto `main` once `feat/better-answers` merged; worktree
  `studio-design-principles`. Two conflicts in `to-network.ts`, both `statusWords(c.value_text ?? "")`
  (main had dropped the `!`).
- Tests on main's checks: `pnpm check` green (1,821 tests), visual green (500; the 25
  screenshots 1.1 to 1.10 changed, approved in Docker, each looked at), e2e green (8).

### Before that (2026-12-09)

- Figma: the visible changes of 1.1 to 1.10 were built ahead of Figma. They are now drawn as
  before and after in Studio page section "38. Design principles: what plan 008 changed on the
  screen, before and after" (`682:29458`; boards A to F: Edit pipeline, Make pipeline, Unknown
  with nothing proposed, Ask without badge, rows, Edit sections). Waiting for the owner's
  review: which boards to change, or which code to take out. Not drawn (nothing visible):
  landmarks, sort label, tab order, the tree chevron.
- Tests: Studio screen tests 1,015 passed, typecheck clean (2026-12-09). Not run: full
  `pnpm check`, visual (Docker was down; every changed screenshot still needs approving),
  e2e.
- Plan 005's "By principle" list and the guide's Principles table are not yet struck through
  for 1.1 to 1.10.

### Next, in this order (agreed 2026-12-09: this plan before more redesign)

1. Owner reviews section 38; change boards or code to match. Board A agreed 2026-12-11: dot and
   Reset stay in both edit windows; the dot is `primary` in code as in Figma. Boards B to F open.
2. Send the phase 4 questions to the owner now, as one list: 4.1, 4.2, 4.5, 4.6 shape the
   redesign.
3. ~~1.11 (A16, B33 only).~~ Done 2026-12-11.
4. Phase 2 (2.1, 2.2, 2.5; document 2.6), each part drawn in Figma first.
5. Phase 3 checks.
6. Then the redesign (Figma sections 33, 35, 36, 37) on these parts.
