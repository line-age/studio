---
title: "Studio Storybook: every component, a first polish pass, tests"
type: feat
status: active
date: 2026-12-06
---

# Studio Storybook: every component, a first polish pass, tests

Repo: `line-age/studio`, `frontend/` only. No model spend. Figma wins where code and
Figma disagree (`.agents/skills/lineage-figma`).

## Why

- Storybook is meant to be the page beside Figma's library (`58:2`). Today it covers 31 of
  113 component files; none of the 28 shadcn primitives in `components/ui/`.
- `components/` (Figma's library parts): 9 of 46 have stories, 2 have tests.
- Workspace Figma open item 3: only Badge, Button and the form controls were ever checked
  line by line against shadcn base-nova. The rest never were.
- With no story, a part cannot be looked at, gets no axe check and no approved screenshot;
  a regression in it shows only if a screen's RTL test happens to see it.

## Measured (2026-12-06, `feat/better-answers`)

| Folder | Files | Stories | Tests |
| --- | --- | --- | --- |
| `components/ui` (shadcn) | 28 | 0 | 0 |
| `components` (parts) | 46 | 9 | 2 |
| `screens/sign-in` | 8 | 3 | via `sign-in.test` |
| `screens/studio/*` | 57 | 19 | 15 own, many via screen tests |

196 approved PNGs in `visual/`. Imported by no app code: `citation`, `legend-item`,
`map-label`, `search-result`, `switch-row`, `ui/item`, `ui/tabs`.

## What gets a story, what does not

Rule from `frontend/AGENTS.md`: a part with states gets stories; a panel or anything needing
the screen's data and store gets an RTL test.

- **Stories:** all of `components/ui`, all of `components/` (live ones), and screen parts
  that stand alone: `panel-toggle`, `follow-map-toggle`, `selection-bar`, `tour-card`,
  `help-dialog`, `empty-chat`, `agent-sources`, `attach-picker`, `list-parts`,
  `pipeline-claims`, citation-dialog `footer`, sign-in `editions-panel`, `sign-in-again`,
  `github-mark`.
- **Stories with `inStudio` decorator** (data from the invented test network, as the
  agent cards do): the four editing modals (`edit-pipeline`, `make-pipeline`, `move`,
  `sections`). Chosen because Figma section 20 draws their states (empty, searching,
  failed save) and only a story puts them beside it; the decorator already exists. Their
  behaviour (save, Undo, Pick on the map) stays in the RTL tests, not repeated in play.
- **RTL only, no story:** `studio-screen`, `studio-map`, `studio-data`, `session-gate`,
  `tour`, `filters-panel`, `properties-panel`, `pipeline-list`, `pipelines-panel`,
  `agent-panel`, `agent-conversation`, `agent-inbox`, `side-panel`, `map-area`.
- **Out of scope:** Agent statement, steps, cards: plan `2026-12-06-001` owns them.

## Phase 0: groundwork (free)

- [x] Work on `feat/better-answers` itself (the owner, 2026-12-06), as plan
      `2026-12-06-001` does. Lands with that branch's PR; rebase if `main` moves.
- [x] Baseline: `pnpm coverage`, keep lines and branches per file of `components/**` and
      the screen parts above. This is the "before" for the PR.
      Measured: 1,244 tests; all files 88.5% lines, 82.2% branches; `components/` 84%,
      87% (`ui/` excluded from coverage). Under 80% lines: note, pin, tool-palette (0),
      pipeline-row, tree-item (33), year-picker (47), error-boundary (50),
      resize-handle (64), date-range-picker (79). Studio commit `f191424` deleted the
      seven unused parts.
- [x] Delete the seven unused parts (the owner, 2026-12-06: delete if unused). Check
      again first (no import, no lazy or string use); one commit, before any story.
      Their Figma components go in the Figma cleanup list (phase 4).
- [x] Sidebar order in `preview.tsx` (`options.storySort`): Foundations, UI, Parts, Sign
      in, Studio. Titles: `UI/Button`, `Parts/PipelineRow`, `Studio/<area>/<Name>`.
- [x] Width per story: a `parameters.width` read by the one decorator (`panel-left`
      default; `panel-right`, `440`, `720`, `full`), replacing ad hoc wrappers.
- [ ] Figma link: one `@see` line with the node URL in each component's JSDoc (shows in
      autodocs and MCP `docs-show`). No new addon.
- [x] Guard test (`src/test/every-component-has-stories.test.ts`): every `.tsx` in
      `components/` and `components/ui/` exporting a component has a sibling
      `.stories.tsx`, or is on a short allow list with a reason. Fails CI when a part is
      added without one.
- [ ] Foundations page: `src/foundations.mdx` (or stories) showing colour tokens, `type-ui-*`
      styles, radius, spacing, control heights, read from `tokens.css`, beside Figma's
      Foundations page `13:2`.

## Phase 1: every component has stories (free)

Per component: one story per state (default, hover/focus via play where reachable,
selected, disabled, empty, long text, Unknown); JSDoc on component, each prop, each
story; invented data; axe `error`. Read the MCP `get-storybook-story-instructions` first
(`pnpm storybook`; the `storybook` MCP server was down at planning time).

- [x] **1a, UI (28):** badge (all variants incl. `unknown`, `cited`, `ai`, `note`,
      `proposed`), button (6 x 4), input, input-group, textarea, select, combobox,
      checkbox, radio-group, switch, toggle, toggle-group, tabs, kbd, breadcrumb,
      separator, skeleton, tooltip, hover-card, popover, dropdown-menu, context-menu,
      dialog, collapsible, calendar, sonner, trace (`item`, `tabs` deleted if unused). Popups: `screen` from
      `storybook/test`, opened in play.
- [x] **1b, Parts (32):** in Figma library order: StatusLabel, StatusBadge, WarningMark,
      CheckMark, RailItem, PanelHeader, ListHeader, ListGroupHeader, ListCell,
      PipelineRow, TreeItem, GroupLabel, Hint, StatusBar, StatusShareBar, LayerRow,
      PanelFooter, Pin, Note, Marker, Bubble, Attachment, ProposalLink, ProposalCard,
      MapControl, ToolPalette, TopbarButton, LoadBar, FilterChip, ResizeHandle, YearPicker, DateRangePicker,
      Icon (one grid story of every icon, "in use" vs not, as Figma `14:2`).
- [x] **1c, Screen parts (~18):** the list above, then the four modals with `inStudio`.
- [x] Each batch (1a, 1b): `pnpm test:visual:update` (Docker), look at every new PNG, commit with
      the stories. Expect roughly 250 new screenshots in all; review in batches.

### Findings from writing the stories

Each marked in its story with `a11y: { test: "todo" }` and a comment, until decided.

1. **Contrast under AA (token questions for Figma).** `muted-foreground` `#617889` on
   `muted` `#f6f8f8` 4.32:1 (rail labels, ListGroupHeader); on `selected` `#bccbd7`
   2.77:1 (code and progress on a selected PipelineRow, TreeItem); on `accent` and the
   status bar grey `#e0e7eb` 3.68:1 (StatusBar, TreeItem as a menu target). In progress
   badge (note on note-subtle) 4.32:1.
2. **Nested interactive in PipelineRow** (structure, not a token): with `onCheck` the
   row (`option`) holds a checkbox; the list in the app is built so. Decide: move the
   box out of the option, or a grid pattern.
3. **Dimmed TreeItem** (half opacity, a section the filters leave out) is under AA on
   purpose. Owner decides.
4. **RailItem's spoken name** reads "Agent , waiting for you" (a stray space before the
   comma, from the sr-only span). A bug: fix in phase 3.
5. **WarningMark's tooltip** has no test: hovering it in a story failed one run in
   three, so it needs an RTL test (phase 2).

6. **More contrast (UI batch):** Kbd (`muted-foreground` on `muted`, 12px); ToggleGroup
   small and pressed (`primary` on `primary-subtle`; likely ScopeSwitch too).
7. **ComboboxInput's trigger has no spoken name** (axe: unnamed button). Not on any
   screen today (the app uses chips). Fix: an `aria-label` on `ComboboxTrigger`.
8. **Calendar breaks axe `label-in-name`**: a day is named "Monday, March 9th, 1931"
   and shows "9" (react-day-picker). Rule turned off in its stories with a comment;
   DateRangePicker the same. Decide: keep off, or fix.
9. **No Badge `proposed` variant** in code, though AGENTS and Figma name one; the app
   uses `ai` with the word "Proposed". Check in phase 4 (Figma or code).
10. **Running stories in parallel with `pnpm check`** can fail on a shared Vite cache.

11. **Calendar arrow keys broken** (bug): `CalendarDayButton` in `ui/calendar.tsx` makes
    a ref to focus the marked day but never passes it to `Button` (upstream shadcn has
    `ref={ref}`); arrows move the mark, focus stays. DateRangePicker's `Keyboard` story is
    `!test` until fixed.
12. **Pickers' popovers have no name** (axe `aria-dialog-name`): YearPicker and
    DateRangePicker.
13. **DateRangePicker names do not match what shows**: the trigger is "Added to Lineage"
    but reads "From to To"; a day's name leaves out its number.
14. **YearPicker**: focus does not go back to the trigger after a pick with the pointer.
15. **Trace contrast**: a pending line is muted at 60%, its description muted at 70%.
16. **Help dropdown menu wraps** its items ("Take the / tour") at the left panel's width;
    check the menu's minimum width against Figma.
17. **DateRangePicker cuts the end date** ("12 Nov 20...") when narrow.
18. **Popups close with Base UI focus guards still in the page**; a story that ends by
    closing one waits for it to be gone, or axe reports `aria-hidden-focus`.

19. **Edit pipeline shows an Unknown name as an empty field with an italic "Unknown"
    placeholder**, not the orange word with a dotted underline the rules ask for.
    Check against Figma `471:17263`; an input may need its own Unknown mark.
20. **Move cannot save a placed section on the test network** (no store membership
    ids): right on store, so its Saving and Not saved stories add a section in none.
21. Combobox arrow button: named "Show the choices" (studio `f209d71`). While the list
    is open Base UI hides all but the input, so the button inside trips
    `aria-hidden-focus`; the app never shows it.

Fixed so far: calendar arrows (`bf961e5`), RailItem's name (`ede4c98`), the pickers'
popover names (`3ff0ecd`), the Combobox arrow's name (`f209d71`). Each failed its
story first.

Progress (2026-12-06): studio `6905266` (UI) and `2b17e7e` (Parts): every file in
`src/components` has stories; 414 story tests pass three runs in a row; 232 screenshots
looked at and approved; `pnpm check` 1,483 tests. The guard test has no not-yet list.
Vite now pre-bundles Base UI (a fresh run reloaded halfway and met two Reacts).

Phase 1c (studio `024ebe8`): 14 screen parts (47 stories) and the four editing modals
(25 stories, `src/test/editing-story.tsx`; Saving and Not saved through a stubbed fetch);
73 screenshots looked at. None skipped. Findings 22 to 24 below.

22. **Help dialog's Words page cannot be scrolled from the keyboard** (axe
    `scrollable-region-focusable`); the rule is off in that story with a comment.
23. **The Storybook test projects are not pinned to the sample** as the unit tests are
    (`VITE_DATA_SOURCE`); the fact window's footer reads `dataSource()`, so a story
    could pass or fail by `.env.local`. Fixed: studio `83e995a` pins both projects.
24. **PipelineClaims cuts names hard** at panel width ("Calder line..."): polish.

## Phase 2: tests where behaviour lives (free)

Progress: studio `1ba0416` (ResizeHandle drag, ErrorBoundary non-Error, WarningMark RTL),
`18938a1` (screen tests 15 s in jsdom: under coverage beside every story several took 3 to
5 s and one failed each run). Coverage, before and after phase 1 and 2: all files 88.5% to
89.1% lines, 82.2% to 83.1% branches; `components/` 84.0% to 95.9% lines, 87.3% to 96.1%
branches. Short of 80% before the last commit: resize-handle (65% lines), error-boundary
(75% branches); both now tested.


- [x] Play functions on states reached by acting: RailItem select, ToolPalette toggle,
      LayerRow toggle, FilterChip remove, ListHeader sort/search, YearPicker and
      DateRangePicker keyboard and range, ResizeHandle keyboard (arrows, Home/End),
      MapControl, SwitchRow, Composer already done.
- [ ] RTL for a part whose rules decide what a person sees and that a story cannot
      reach: StatusLabel's Unknown mark, StatusShareBar counts and rounding, PipelineRow
      name/Unknown-name props, TreeItem `Show proposed`. Nothing checked twice.
- [ ] Coverage after, per changed file: lines and branches. Target: every file in
      `components/**` at or above 80% lines; each uncovered branch either gets a test or
      the code is questioned.

## Phase 3: first polish pass, code side (free)

Open item 3, done part by part. Each difference is decided one way: code moves to Figma,
or Figma is out of date (the app went ahead with the owner's approval) and goes on the
phase 4 list. Order by how much of the screen it is: PipelineRow,
TreeItem, AttributeRow, StatusLabel, RailItem, PanelHeader, ListHeader, Select,
Checkbox, Switch, Tooltip, Dialog, DropdownMenu/ContextMenu, then the rest.

- [ ] Per part: its story beside the Figma node (`get_screenshot`, `get_design_context`
      after loading `figma-design-to-code`; `create_session` on `hbofXZlZNRK4L1MbG7wQsf`
      first) and the base-nova registry JSON (`ui.shadcn.com/r/styles/base-nova/<name>.json`).
      Check: size, padding, radius, tokens (no raw colours, no `dark:`), `type-ui-*`,
      states (hover, pressed, focus ring, selected, disabled), the deliberate departures.
- [x] Findings table in this plan: part, story, Figma node, difference, severity,
      which side moves (code, Figma, or the owner decides).
- [ ] Fixes: a structural change gets a `Refactor:` commit with the stories and
      screenshots frozen; the visual fix after, its PNGs re-approved and looked at.
- [ ] Also run the `polish` and `web-design-guidelines` skills over the Parts stories; only
      what agrees with Figma is fixed without asking.

### Review results (2026-12-06, read only)

Two passes, nothing changed in code or Figma. **A**: every library and section-local
part in Figma against its code and approved screenshots (33 findings: 1 high, 14
medium, 18 low). **B**: the whole app in Chromium on the sample at 1728 x 1000, 1280
x 800 and 864 x 500, Nielsen 27/40 (41 findings: 4 high, 17 medium, 20 low; 7 where
Figma is behind). Not reachable on the sample: Agent answers and cards, sign-in, save
failures. Screenshots of B: scratchpad `phase3-shots/` (temporary). Findings 1 to 24
above and the earlier 14-item list are not repeated.

Duplicates folded: A1 = B7 = F3 (the list row), A3 = F4 (counts on section rows),
A4 is the visible half of B1 (no keyboard menu), A9 continues the rail-label item.

**Triage**

- *Code, no question (fix next, failing test first):* B1 (Shift+F10 opens the row
  menu), B2 (right click on the map selects then opens the menu), B5 (fit pads by the
  side panels), B6 (chevron a real disclosure), B8 (code beside "Unknown name"), B9
  (Agent title does not shrink), B10 (last chat line not under the composer), B15
  (Edit pipeline footer and Reset as Edit sections), B16 (code and name in Make
  pipeline), B19 (Unknown row: no hover when it opens nothing), B20 (selection bar
  for every selection), B21 (source kind and Open source), B22, B23, B24, B26, B27,
  B29, B30, B31, B32, B37, B38, A16, A17, A18, A31, A33.
- *Owner decides first:* B3 (no way to decide a proposal while the inbox is off), B4
  (unticking a pipeline empties the panel), B7 (progress back in the row), B11 (200%
  zoom), B12 (dashed state lines on the basemap), B13 (removal mark in Pick), B14
  (Geometry in Edit), B17, B18, B25, B28, B36, B39 (does "never name store" cover the
  Agent's words), B40, B41; A3, A4, A9, A13, A15, A19.
- *Figma (phase 4):* A1, A2, A5 to A8, A10 to A12, A20 to A30, A32; F1 to F7; B35.

**By principle** (Figma's seven, as `studio/frontend/docs/design-system.md` defines
them for Studio; fixed items struck through; plan 008 to 2026-12-11)

- *Hierarchy:* ~~B7 (progress gone from rows)~~, B9 ~~(Agent title cut)~~, ~~B38~~, B41, A1.
- *Progressive disclosure:* ~~B6 (pipeline facts by chevron)~~, ~~B19 (Unknown row opens
  nothing)~~, B35, B36.
- *Consistency:* B2 ~~(map right click)~~, ~~B12 (dashes mean two things)~~, ~~B15~~, ~~B16~~,
  ~~B22~~, ~~B24~~, B25, ~~B30~~, ~~empty-search wordings~~, A1 to A33 (Figma against code), F1 to F7.
- *Contrast:* findings 1 and 6 (ring 1.48:1, borders 1.66:1), B13 (removal mark).
- *Accessibility:* B1 ~~(Shift+F10)~~, ~~B6~~, B11 (200% zoom), ~~B31~~, ~~B32~~, ~~B37~~, A4.
- *Proximity:* B6 (a pipeline's facts on the left, a section's on the right), B40.
- *Alignment:* A17 ~~(error 12 px off)~~, A7, ~~A16~~, A18, ~~B33~~ (no change: controls already solid), B34.
- *Other (control, feedback, error prevention):* B3, B4, ~~B5~~ (not reproduced), ~~B8~~, B10 ~~(newest line
  hidden)~~, B14, B17, B18, ~~B20~~, ~~B21~~, B23 ~~(0 things)~~, ~~B26~~, ~~B27~~, B28, ~~B29~~, B39.

**A. Parts against Figma**

| # | Part | Story | Figma node | What differs or what is wrong | Severity | Which side moves | Proposal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | PipelineRow | Parts/PipelineRow (all) | `61:185` | Figma: two lines, 59 px (pad 12/10, gap 10): name over "P-012 · 6 sections", right side a status word (StatusLabel "Unknown" / "All cited") over "38 of 42 claims". Code: one line, 32 px (`h-8`, gap 6): chevron, box, name, "4/6 done"; no status in a row (frontend AGENTS: "holds no counts by status"; progress "4/6 done"). The library teaches a row the owner removed. The section 35 sketch `ListRow` (`651:28422`, 300 x 32, pad 12, gap 8) already matches code. | high | Figma | Rebuild PipelineRow from the ListRow sketch: Kind (pipeline, proposed, first-seen), Checked (unchecked, checked, indeterminate), Expandable, State. Rewrite its description. |
| A2 | PipelineRow, proposed | Parts/PipelineRow/Proposed | `61:185`, Badge `58:228` | Code shows the bare score "0.82" then Badge `ai` with the word "Proposed". Figma PipelineRow has no proposed variant; Figma's Badge has `proposed`, code's has not (plan finding 9). | medium | Figma (variant); code per finding 9 | Add Kind=proposed to the rebuilt row; settle finding 9 in the same move. |
| A3 | TreeItem, trailing | Parts/TreeItem: Default, No name, Long name | `61:223` | Stories show "2/3 cited" and "2 Unknown" (StatusLabel) at the right; the app passes `trailing={null}` (`properties-panel.tsx:332`), so a section row never shows either. "2 Unknown" on a section row contradicts "No Unknown count on a section row". Figma shows "7 of 7" in mono. JSDoc still says the right side shows the counts. | medium | owner decides, then code and Figma | If nothing goes there: drop `trailing` from TreeItem and its stories, drop Count / Show Unknown in Figma. If something should: say what, and use it in the app. |
| A4 | TreeItem, AttributeRow: more button | TreeItem, AttributeRow (all) | `61:223`, `61:267` | Figma's hover, focus and selected variants carry a trailing "more" (⋮) button; code has none: the menu opens only on right click (or the keyboard menu key), so it cannot be found by looking. | medium | owner decides | Either add a ghost `icon-xs` more button on hover and focus (keyboard and touch reach the menu), or drop it from Figma and say in the description that the menu is a right click. |
| A5 | TreeItem, states | Parts/TreeItem: Ticked, Dimmed, Menu target, No name | `61:223` | Code has Ticked (box on, row not selected), Dimmed (filter leaves it out; plan finding 3), Menu target (ring while its menu is open) and No name (the code as the name); Figma has none. Figma has `Show proposed`, which no TreeItem story shows. | low | Figma | Add Checked, Dimmed and Menu-target variants; drop or show Show proposed. |
| A6 | AttributeRow, marked and loading | Parts/AttributeRow: Marked, Marked with a proposal, Loading, Long value | `61:267` | Code has the WarningMark after the value (studio#21), a skeleton for the sources while detail loads, and a cut long value. Figma's library AttributeRow has none (the mark is only in section 30's frames). Figma's Unknown variant shows a source count "1": an Unknown with a source. | medium | Figma | Add `Show warning` and `Loading` properties; set the Unknown variant's source count off. |
| A7 | AttributeRow, label inset | Parts/AttributeRow | `61:267` | Both sides indent 50 px (`pl-12.5`; Figma padding 50, raw, not a Scale token); label column 72 (`w-18`). Matches, but neither is a token. | low | both | Add `layout/tree-indent` (50) to Scale, or derive it (chevron 14 + gap + box 16 + gap + 12). |
| A8 | RailItem, label type | Parts/RailItem (all) | `61:83` | Figma label is unstyled 9 px Medium (5 texts, the "unstyled texts" of the audit); code is `type-ui-2xs` (11/16, regular; the active label heavier). Figma's sample label is "Pipelines"; the app's items are "Network" and "Agent". | medium | Figma | Bind the label to `ui/2xs` (and `ui/2xs-medium` when active); sample labels Network and Agent. |
| A9 | RailItem, active and indicator | Parts/RailItem: Active, Active with a dot, Waiting | `61:83` | Figma active is the light blue tint (a documented departure from shadcn), the badge a yellow count "unread Agent notes". Code active is a grey chip (`bg-sidebar-accent`, #e0e7eb) with a heavier label, and the indicator a dot: primary blue "filters applied", purple when the Agent waits. The workspace notes list "the rail's solid active chip and state dots" as app-ahead. | medium | owner decides | Owner picks blue tint or grey chip; then Figma gains Indicator (none, primary, ai) in place of Show badge / Badge count, and its description loses "unread Agent notes" (notes are off). |
| A10 | PanelHeader | Parts/PanelHeader (all) | `61:111` | Figma has `Show badges` (cited and Unknown counts) and no leading action; code has no status counts (rule) but has a back arrow (Filters), a count after the title ("2 on") and a text action ("Clear all", "Edit"). Right padding: Figma 12 (`spacing/3`), code 8 (`pr-2`, so a ghost button's edge lines up). | medium | Figma | Replace Show badges with Show back and an Action (text or icon); keep right padding 8 and note why in the description. |
| A11 | Composer | Parts/Composer (all) | `81:463` | Figma placeholder "Type @ to add it"; code "Type # to add it" (`#` is the trigger). Figma has no Working state (Stop in place of Send); code has no Disabled story. The Examples story's screenshot shows the fixed placeholder, so the typed examples it is named for cannot be seen. | medium | Figma; story low | Figma: "#", a Working variant. Story: pause the examples on one typed example for the screenshot, or rename the story. |
| A12 | Attachment | Parts/Attachment: Removable, Pipeline | `81:359` | Code has a remove (×) button and a pipeline kind ("Pipeline, 6 sections"); Figma has neither, and its meta reads "S-0142 · Diameter" against code's "Section S-0149". | low | Figma | Add Removable and Kind (section, pipeline) and the meta wording. |
| A13 | ProposalCard | Parts/ProposalCard (all) | `81:621` | Figma: Badge `ai` "AI", "Proposed by the Agent", states waiting, accepted, rejected with an outcome line. Code: Badge `ai` with the word "Proposed", "Proposed by cite" or "Waiting for a decision", no accepted or rejected state (the card goes once decided). Section 28 says DecisionCard replaces ProposalCard in the chat; the inbox still uses it (`agent-inbox.tsx`). | medium | owner decides | Decide whether the inbox moves to DecisionCard. If it stays: Figma takes code's badge and wording and drops the decided states. |
| A14 | ProposalCard, value type | Parts/ProposalCard: Long evidence | `81:621` | Values are `type-ui-mono-sm`; a long owner ("Alder Gas Company of Harlow and Brecken") wraps over two lines in mono, hard to read. Mono suits codes and numbers, not names. | low | code and Figma | Mono only for measures and codes; text values in `type-ui-sm-medium`. |
| A15 | ModalHeader | Studio/Editing modals (Changed, Invalid, Not saved) | `469:17257` | Figma: 52 high, padding 16, gap 8: title (`ui/sm-semibold`) and meta (`ui/sm`) on one line. Code (`edit-modal.tsx:80`): meta under the title (`gap-1`), about 72 high. | medium | owner decides | Pick one; the stacked meta reads better at 480 with long metas ("Move 3 sections · P-0012 · 6 sections"). Then the other side follows. |
| A16 | ModalFooter | Studio/Editing modals | `469:17263` | Figma summary is `ui/xs`; code `type-ui-sm` and truncated with no tooltip (plan polish item, truncation). | low | code | `type-ui-xs`, or Figma to `ui/sm`; wrap to two lines rather than cut. |
| A17 | Edit modal field error and hint | Parts/EditModal: Invalid | `469:17256` section | Error and hint are indented `pl-[7.5rem]` (120); the input starts at 96 + 12 = 108, so "Give a value." sits 12 px right of the field's edge. | medium | code | Indent by the label column plus the gap (`pl-27`), or lay the row out as a grid so both share a column. |
| A18 | FoundSet | Parts/FoundSet (all) | `627:26727` | Figma: gap 8 between line, note and buttons; note `ui/sm` muted. Code: `gap-0.5`, buttons `pt-1.5`, note `type-ui-xs`. The story's invented rule says "in no group"; Figma says "in no pipeline". | low | code | `gap-2`, note `type-ui-sm`; story wording as Figma. |
| A19 | LayerRow | Parts/LayerRow: Hidden, Always drawn, Name only | `80:476` | Figma Hidden mutes the whole row (key, name, meta); code mutes the name only. Code has Always drawn (no eye) and Name only (Scanned map); Figma has neither. | low | owner decides | Muting the key too says "not drawn" better; add the two variants to Figma. |
| A20 | Menu, MenuItem | UI/ContextMenu | `133:518`, `133:515` | Menu's description says "Add to the Agent chat" is always the base item; the owner replaced it with "Ask" on 2026-11-22. | low | Figma | Rewrite the description; base item "Ask". |
| A21 | ToolPalette | Parts/ToolPalette | `81:518` | Description and component: five tools; the app shows two (Select, Lasso; the rest hidden until built). | low | Figma | A two-tool variant, or say in the description which are hidden. |
| A22 | Parts with no Figma component | ClaimCard, FilterChip, StatusBadge, StatusShareBar, SectionLinkRow, WarningMark, CheckMark, ListCell, ResizeHandle, YearPicker, DateRangePicker, EditModal (field row), DecisionCard | none | Thirteen parts in code have no Figma component; DecisionCard (sections 28, 29) is frames only. | medium | Figma | Components on the library page, in phase 4. |
| A23 | Figma components with no code | SwitchRow `80:492`, SearchResult `80:397`, LegendItem `80:496`, MapLabel `81:545`, Citation `119:1257`; Pin `81:369` and Note `81:373` exist in code but notes are off | n/a | Deleted from code on 2026-12-06 or out of use. | medium | Figma | Move to Archive (phase 4), after the named version. |
| A24 | Parts outside the library | FoundSet `627:26727`, KeyRow `627:26746`, ModalHeader, ModalFooter, ModalSectionRow (`469:17257` to `17275`), SourceCard `488:19870`, SourceRow `331:13191`, Avatar `463:17223`, AccountButton `463:17264`, MapPickLabel `482:19090`, DialogHeader/Footer `314:12321`, `314:12360` | n/a | Live components on the Studio page; instances elsewhere point into a working page. | medium | Figma | Move to the library (phase 4). |
| A25 | Figma descriptions out of date | PipelineRow, TreeItem, PanelHeader, RailItem, ListGroupHeader | as above | Describe status words, Unknown counts and summary badges on rows and headers, and "unread Agent notes"; ListGroupHeader says "used in search results"; code uses it for list groups ("Pipelines", "Not in a pipeline"). | low | Figma | Rewrite from the JSDoc when the parts are rebuilt. |
| A26 | Escaped descriptions | Citation `119:1257`, Note, Menu, MenuSeparator, ModalSectionRow, SourceRow, AccountButton | as listed | Descriptions hold `&amp;amp;amp;#39;`, `&#39;` and `&quot;` (the lesson in the workspace notes). | low | Figma | Replace the entities with the characters. |
| A27 | Unstyled text in parts | DialogHeader `314:12321`, DialogFooter `314:12360` (raw 12), SourceRow `331:13191` (raw 14 and 12, 3 texts) | as listed | Raw sizes, no text style; DialogHeader and DialogFooter have no description and are 1100 wide. | low | Figma | Bind `ui/*` styles; add descriptions; resize to the dialog's real width. |
| A28 | Checkbox | UI/Checkbox | `58:206` | Figma has indeterminate; the Checkbox stories have no Indeterminate (only CheckMark through PipelineRow's Partly selected). Code has Invalid; Figma has not. | low | both | Story Indeterminate; Figma State invalid. |
| A29 | Select | UI/Select: Small, Invalid | `58:197` | Code has a small size (28) and Invalid; Figma neither, and no focus state (only open). | low | Figma | Add Size sm and States focus, invalid. |
| A30 | IconButton | UI/Button: Icon only | `58:152` | Figma has a `selected` state; shadcn Button has none (a pressed toggle is Toggle). | low | Figma | Drop `selected`, point to Toggle in the description. |
| A31 | ScopeSwitch | Studio/Panels/ScopeSwitch | `403:14743` | Unchosen items use `text-foreground/70` (opacity on a token) where Figma uses the muted text colour. Section 35 means to replace the switch. | low | code (if it stays) | `text-muted-foreground`, or leave it until section 35 is decided. |
| A32 | StatusLabel | Parts/StatusLabel: Unknown with a count | `61:51` | Code story "2 Unknown"; Figma's Label property covers it but no variant shows a count. | low | none | Fine as is; only used where a count is allowed. |
| A33 | Visual screenshots | decision-card, agent-search-card, agent-steps, agent-way-on | n/a | 30 `*-darwin.png` files sit in `visual/` beside the Linux ones (not tracked by git). Screenshots are approved on Linux only. | low | code | Delete them; add `visual/**/*-darwin.png` to `.gitignore`. |

**B. The app in the browser**

| # | Where | What is wrong or could be better | Why it matters | Severity | Which side moves | Proposal |
|---|---|---|---|---|---|---|
| B1 | Every list row and section row, keyboard | Every change (Edit, Move, Make pipeline, Remove, Sections, Ask) is only in the right-click menu. From the keyboard it opens only with the ContextMenu key; Shift+F10 does nothing on a list row or a tree row. Mac keyboards have no ContextMenu key, so a keyboard user on a Mac cannot change anything. | a11y (WCAG 2.1.1); flexibility | high | code | Open the same menu on Shift+F10 on `option` and `treeitem` rows. Also add one visible way in, such as a "More" button on the opened row or in the right panel's header, that opens the same `pipeline-actions` menu. |
| B2 | Map, right click on a line that is not selected (`18-menu-map-line`, `21-menu-map-selected`) | Nothing happens: no menu and no selection. It works only after a left click has selected the line. Tour step 8 says "Right click a section or a pipeline to change it." | consistency with OS convention (a right click selects, then shows the menu); feedback | high | code | A right click on an unselected line first selects it (as a plain click does), then opens its menu. |
| B3 | Proposals: "1 proposal" on a row, the fact window, the "Needs your decision 6" filter (`14-fact-diameter-proposal`) | Nothing can be decided anywhere. The inbox is off (`INBOX_SHOWN = false`); the fact window offers only "Ask the Agent about this", and on the sample the Agent cannot answer. The screen keeps asking the person to decide and gives them no way to. | user control; match between promise and action | high | owner decides | Either bring back a decision path (the inbox, or Accept and Reject in the fact window's proposal card), or until then stop calling it "Needs your decision" (for example "Proposals waiting"). |
| B4 | Right panel, "Select all sections" box (`29a-untick-all`) | Unticking it empties the panel ("Nothing selected"), and the pipeline being read disappears. To work on one section of a pipeline, a person must untick the six others one at a time; Edit, Move and Remove then appear in the menu. | user control; efficiency; reading and selecting are mixed | high | code (owner on the rule) | Keep the pipeline open when its box is unticked, since reading is not selecting. Add "Select only this" to a section row's menu, or make Alt-click do it. |
| B5 | Map fit after choosing a pipeline (`11-pipeline-selected`, `48-1280x800-selected`) | The fit is too tight: at 1728 the Calder Valley lines run off the right and top edges; at 1280 only its middle shows. The fit seems to ignore the side panels. | visibility; the person does not see what they chose | medium | code | Pass the side panels' widths as padding to `fitBounds`, and fit again when the right panel opens. |
| B6 | List, pipeline row chevron (`10-chevron-click`) | The chevron opens the pipeline's own facts (Name, Owner, Operator) inside the left list. It is an `aria-hidden` span: ArrowRight does not open it and a screen reader is not told it opens. Choosing the pipeline does not show those facts in the right panel, which AGENTS.md says it does. | a11y; consistency: a section's facts are on the right, a pipeline's on the left | medium | code (Figma behind on the placement) | Make the chevron a real disclosure (`aria-expanded`, ArrowRight and ArrowLeft), or show the pipeline's facts above its sections in the right panel, as AGENTS.md says. |
| B7 | List rows (compare `04-all` with `figma-s18-all`) | A row shows only a section count. Figma section 18 shows progress ("4/6") and a status chip, and AGENTS.md says progress reads "4/6 done". The list no longer says where work is left. | hierarchy: the main question of a review desk ("what needs me?") has no answer at a glance | medium | owner decides | If the status chip went because of the "In progress everywhere" problem, keep the "4/6 done" progress at least, or note the decision in Figma. |
| B8 | List, pipelines with no name (`04-all`, `05-pipelines`) | Two rows read "Unknown name" with nothing visible to tell them apart; their codes (P-017, P-031) are only in the spoken label. The Move modal shows the code, but the list does not. | recognition; error prevention when choosing one | medium | code | Show the code in mono beside "Unknown name" in the row, as the right panel's heading does. |
| B9 | Agent panel header (`34-agent-empty`) | The title is cut to "Ag..." because "Changes nothing until you approve" takes its room at 300 px. | hierarchy; the panel's name is lost | medium | code | Keep the title from shrinking (`shrink-0`) and let the subtitle truncate, or put the subtitle on its own line. |
| B10 | Agent, after sending (`35-agent-sent`) | The newest line ("The Agent cannot answer yet. The question stays here...") runs under the composer and is cut off. | feedback: the reply to what was just done is hidden | medium | code | Scroll the log to its end with bottom padding equal to the composer's height, or keep the composer out of the scroll area. |
| B11 | 200% zoom, or 864x500 (`49-zoom200-selected`) | The side panels keep 300 and 361 px; the map is about 140 px wide; the selection bar is hidden behind the map controls. Nothing folds. | a11y (WCAG 1.4.10 reflow); layout | medium | code + Figma | Below a width breakpoint, show one side panel at a time, or start with the right panel folded. Let the selection bar wrap under the controls. |
| B12 | Basemap (`06-unplaced`, `39-map-key`) | State boundaries are grey dashed lines, the same mark the key gives "Proposed path or end" ("dashes say what waits for a person"). | consistency of the map's language; misreading | medium | code (owner on the basemap) | Draw boundaries solid and lighter in the style, or move proposals to a dash pattern the basemap never uses. |
| B13 | Pick on the map (`27b-pick-two`) | A section marked for removal is drawn faint, which looks like every other grey line that is not in the pipeline. Only the hover label tells them apart. | feedback; error prevention before Save | medium | Figma, then code | Give "will be removed" its own mark (for example faint with a struck-through label, or faint red), still never dashed. |
| B14 | Edit section (`32-edit-section`) | Geometry is a free-text box holding "3 points, traced". Typing there cannot mean anything. | error prevention | medium | code (owner on the field list) | Leave Geometry out of the Edit window, or show it read only. |
| B15 | Edit pipeline (`23-edit-pipeline-changed`) | The footer says "Will update Name", but AGENTS.md says an edit adds a claim beside the old one. It does not say from what to what, and there is no changed dot or Reset as the Edit sections window has. | consistency between the two edit windows; honest feedback | medium | code | Word it as Edit sections does ("Will set Name to Tolland trunk"), and add the dot and Reset. |
| B16 | Make pipeline (`31-make-pipeline`) | Sections are listed by code only (S-0900 to S-0903); every other modal shows the code and the name. | recognition | medium | code | Use the same code-and-name row as the Sections modal. |
| B17 | Menu on a section when the whole pipeline is ticked (`17-menu-section-in-selection`) | "7 sections selected" offers Make pipeline and Add to a pipeline for seven sections that are already Calder Valley. A new pipeline made of an existing one is almost surely a mistake. | error prevention | medium | owner decides | Hide Make pipeline when every selected section is in the same pipeline, or warn in the modal. |
| B18 | Menu on an edition row ("1937 edition") | It offers only Ask. Make pipeline and Add to a pipeline for those sections in no pipeline are offered only after selecting a section in the right panel. | efficiency; discoverability | medium | owner decides | Offer Make pipeline and Add to a pipeline on an edition row, acting on its sections. |
| B19 | Right panel, an Unknown row with nothing proposed (`15-unknown-click`) | The row reacts to hover, but a click does nothing. | feedback | medium | code | Open the fact window with "No source yet" and Edit and Ask, or remove the hover state from rows that do not open. |
| B20 | A link that opens a pipeline (`?p=`, `45-opened-from-link`) | The sections are selected, but no selection bar ("Ask the Agent") shows. A click in the list shows it. | consistency | medium | code | Show the bar for every selection, whatever made it. |
| B21 | Fact window, source card (`13`, `14`; compare `figma-s30`) | The source has a generic grey "Source" pill. Figma section 30 shows its kind (Journal, Map) and "Open source". | recognition; the next step is missing | medium | code | Show the source's kind in the pill and an "Open source" link when there is a URL. |
| B22 | Search header (`07-search-harlow`, `08-search-nothing`) | "3 match", "0 match". | copy | low | code | "3 matches", "No matches". |
| B23 | Agent, sent question on the sample (`35-agent-sent`) | "Asked about 0 things in Calder Valley network." | copy | low | code | Leave the clause out when nothing is attached. |
| B24 | Filters, search fields (`09-filters`) | The placeholders differ: "Type to find an edition…", "Type to find a tracer…", "Search companies", "Inches, for example 31". | consistency | low | code | Use one pattern ("Find an edition…", "Find a tracer…", "Find a company…"). |
| B25 | Modal buttons (`22` to `33`) | The main button is Save, Save changes, Update 4 sections, Move 1 section or Make pipeline. Some carry a count and some do not. | consistency | low | owner, then Figma | Pick one rule (verb and count) and apply it in `edit-modal.tsx`. |
| B26 | Edit window dates (`32`, `33`) | "Originally: 1937 edition" shows under a field that still holds 1937 edition. | noise | low | code | Show "Originally" only once the value has changed. |
| B27 | Edit 4 sections (`33-edit-selected`) | Geometry says "Mixed" twice: as the placeholder and as a chip. | noise | low | code | Keep one. |
| B28 | Move modal (`29-move`) | It offers the proposed pipeline "Unknown name · P-031 · 0 sections" as a destination. | error prevention | low | owner decides | List proposed pipelines apart, or leave them out. |
| B29 | Fact window, a proposal (`14`) | "Proposed" shows three times (the group heading, the card badge, the badge on the Ask button), and the Ask button's spoken name starts with "Proposed". | noise; a11y name | low | code | Drop the badge on the Ask button. |
| B30 | Right panel values (`12-section-open`) | Status reads "operational" in lower case beside capitalised values: the raw word from the data. | consistency; match with the real world | low | code | Word status values through `evidence.ts`, as dates are. |
| B31 | Landmarks | The side panels are named "pipelines", "lines", "agent" and "Properties", in lower case and unlike their headings. | a11y | low | code | Name each region after its heading ("Network", "Agent", the selection). |
| B32 | List column sort button | Its spoken name is "Pipeline or edition order: first first. Reverse it". | a11y copy | low | code | "Sorted A to Z. Reverse" or "Oldest first. Reverse". |
| B33 | Map, right edge (`01`, `06`) | Basemap labels (for example a town name) sit under the map controls. | polish | low | code | Pad the map's label area by the control column's width, or give the controls a solid backing. |
| B34 | Tour step 9 (`02-tour-09`) | "Hold Cmd to select several" is drawn over the selection bar. | polish | low | code | Keep the hint under the bar while the tour runs too. |
| B35 | Help dialog (`38-help-dialog`) | "Take the tour again" is a primary button inside the topic list; "Help" is a topic inside Help; a short text sits in a large empty pane. | hierarchy | low | Figma, then code | Move "Take the tour again" to the dialog's footer; drop the "Help" topic. |
| B36 | Filters (`09-filters`) | Choices with a count of 0 are offered (Sufficient 0; Unknown in: First seen 0). | noise; dead ends | low | owner decides | Hide zero choices, as whole groups already are, or show them disabled. |
| B37 | Tab order | After the map, Tab goes to the tool palette at the bottom, then to the controls at the top right. | a11y (focus order) | low | code | Put the palette after the top-right controls in the DOM. |
| B38 | Pipeline facts in the list (`10`) | The name reads "Tolland, by 1936", as if the date were part of the name. | copy | low | code | Show the period apart in muted text, as the fact window does. |
| B39 | The sample's Agent thread | The answers say "store" ("What does store say about this?", "Store holds these claims"); the rule for failures is that nothing a person reads names store. | match with the real world | low | owner decides | Decide whether the rule covers the Agent's words. |
| B40 | Right panel, an Owner read from the pipeline | Nothing on the row says the value is the pipeline's; only the fact window says "From the pipeline". | recognition | low | owner decides | A muted "pipeline's" after the value, or the same icon the fact window uses. |
| B41 | Status bar | "Zoom 8.25 · Centre 36.330, -97.125" takes a full row under the list; it is debug information to a reviewer. | minimalism | low | owner decides | Hide it, or keep it only behind a setting. |

**Figma behind the code on purpose (phase 4, not bugs)**

| # | Where | What code has that Figma does not |
|---|---|---|
| F1 | Top bar (`24:3`, section 18) | Figma still shows the menu, Edited, Undo, Redo, Settings, Export and Review changes. Code shows the network select and Help only (`top-bar.tsx`: "Settings is gone"). |
| F2 | Map key (section 18) | Figma has Solid and Dotted by status and "Change how lines are drawn". Code says "Every section is drawn solid" and has no link. |
| F3 | Left list (section 18) | The pipeline row's chevron with Name, Owner and Operator under it; no status chips (see 7). |
| F4 | Right panel heading (`24:3`, section 30) | Figma shows "38 cited / 4 Unknown" counts and "7 of 7" on each section row. Code shows neither, per the "no counts by status" rule. |
| F5 | Fact window (section 30) | Code adds "Applies to: From the pipeline" as a link to the pipeline. |
| F6 | Edit section window | Built, not drawn (AGENTS.md: "needs a Figma design"). |
| F7 | `24:3` itself | Still the "Pipelines 12 in view" list with editions in force, Filters in the rail and a yellow-era layout. Sections 18, 30 and 31 replace it; `24:3` should be redrawn from them or archived. |

## Phase 4: Figma, organised as a designer would, and kept in sync (Figma writes)

The owner, 2026-12-06: clean Figma up, organise it the way designers do, and keep
screens and components consistent across screens and in sync with code. Load
`figma-use` (and `figma-generate-library` for library work) before any `use_figma`;
`create_session` on `hbofXZlZNRK4L1MbG7wQsf`. All sample data stays invented.

### Target structure (pages, in this order)

| Page | Holds |
| --- | --- |
| Cover | File name, status legend (Ready, In review, Exploration, Retired), owner, last sync date, links to Storybook and the repo. |
| Foundations | Colour (`Color` variables as swatches), type (`ui/*`), spacing, radius, control heights, layout widths, shadows, icons. Every value a variable or style. |
| Components | The library. One section per group, same groups and names as the Storybook sidebar: UI (shadcn), Parts, Map, Agent, Editing, Sign in. Each component: variants for every state, properties, a description (usage note), a link to its story. |
| Layout | Screen shells as components: TopBar, Rail, LeftPanel, RightPanel, AgentPanel, MapArea frame. Every screen is built from these. |
| Screens | The current app, one frame per state that ships, at 1728 x 1000, built only from library instances. Grouped by area (List, Map, Section, Pipeline, Editing, Agent, Sign in). Status tag on each. |
| Flows | Prototype flows (today's starting points), each on Screens frames, not copies. |
| Explorations | Sections 10 to 34 as they are now: drawn proposals, kept for history and review. Each tagged Ready (built), In review, or Superseded by. |
| Archive | Retired components (deleted from code), superseded pages' content worth keeping. Nothing used by Screens. |

Page `0:1` (the owner's original frame) is left as it is, moved to the end.

### Rules that keep it consistent

- One meaning, one component: the same thing looks the same on every screen. A screen
  never holds a hand-drawn copy or a detached instance of a library part; the few
  hand-drawn things (map lines, handles) are components too (MapLine, MapHandle).
- No raw values: every fill, stroke, text style, radius and gap is bound to a variable
  or style. Auto layout everywhere a code flexbox exists.
- Names match code: Figma component = React component name; variant properties =
  props; groups = Storybook titles (`lineage-figma` naming rule).
- A new state is added to the component, never drawn on one screen.
- Explorations may break the rules; Screens may not. A built exploration becomes a
  Screens frame made of library instances, and its exploration is tagged Built.

### Steps

- [x] **Audit (read only):** a `use_figma` script that lists per page and per top frame:
      detached instances, nodes with raw colours, text without a style, local (non
      library) components, instance counts per library component. Save the output as
      the baseline in this plan.
- [ ] **Inventory:** library (`77:113`) against Storybook: in both, Figma only, code only.
- [ ] **Owner saves a named version** (File > Save to version history) before any page
      moves or deletes. The tools cannot.
- [ ] **Pages:** create the structure above; move, do not redraw. Superseded pages
      (Controls, Domain, Studio reference, Measurements, Slides), `Size` collection and
      `text/*` styles deleted after checking nothing uses them (open item 1).
- [ ] **Library:** promote section-local parts (ScopeSwitch `403:14743`, ModalHeader,
      ModalFooter, ModalSectionRow, FoundSet, KeyRow, EditionsPanel, DevelopedBy,
      `icon/github`, the action card of section 28); draw parts code has and Figma lacks
      (Tooltip, Popover, Dropdown Menu, Tabs, Table, SelectionBar states); Retired parts
      (Citation, LegendItem, MapLabel, SearchResult, SwitchRow) to Archive once their
      instance count is zero.
- [ ] **Phase 3 findings** where Figma is out of date: update the component, all variants.
- [ ] **Foundations** (open item 2): hover/pressed tokens, `destructive`, `secondary`,
      `radius/2xl`; tokens re-exported (`pnpm tokens:build`) and `pnpm tokens:check` green.
- [ ] **Layout shells**, then **Screens**: rebuild each shipped screen from shells and
      instances; swap detached copies for instances. The yellow map background goes to
      the Mapbox light basemap the app uses (open item 6).
- [ ] **Explorations:** move sections 10 to 34, tag each with its status and its plan.
- [ ] **Cover** with the status legend and sync date.
- [ ] **Audit again:** zero detached instances and zero raw values on Screens and
      Components; the numbers go in this plan.
- [ ] **Gate:** the owner reviews the file before Archive deletes.

### Audit baseline (2026-12-06, read only)

Pages now: Studio reference, Measurements (empty), Slides (empty), Foundations, Icons,
Controls, Domain, Studio (37 top-level nodes), Components 2 (shadcn). No "Page 1" any more.

- **Library page:** 52 components and sets. All fills and strokes bound; only RailItem
  has text without a style (5 layers). Clean.
- **Studio page:** 39,965 nodes, 12,593 instances. Outside instances: 203 raw fills, 61
  raw strokes, 194 texts without a style, 27 detached frames.
  Worst: 17 (bulk edit: 68 fills, 17 strokes, 34 texts), 14 (history: 67 fills), 13
  (35 fills), 33 (31 strokes), 20 (16 texts), 26 (16 texts), 30 (14 detached), 4 (5
  detached), 31 (4 detached).
- **Components living on the Studio page, not the library (20):** ModalSectionRow (43
  uses), FoundSet (37), ModalHeader (28), KeyRow (20), ModalFooter (20), Avatar (11),
  SourceCard (11), SourceViewer (7), DialogHeader (7), DialogFooter (7), DevelopedBy (5),
  ScanZoomControl (4), icon/github (4), EditionsPanel (4), AccountButton (3), FindingCard
  (2), MapPickLabel (2), SourceRow (1), icon/sign-out (1), "ListRow (sketch, section
  35)" (91). Two loose sets (SourceRow, SourceViewer) sit at page level.
- Section 35 "Group by any fact" exists and is not in workspace `AGENTS.md` yet.
- Library parts with no code since 2026-12-06: SwitchRow, SearchResult, LegendItem,
  MapLabel, Citation (`119:1257`).

### Keeping code and Figma in sync

- [ ] Each Figma component's description carries its Storybook story link; each
      component's JSDoc carries its Figma node link (phase 0).
- [ ] Code Connect, if the Figma plan allows it: map each library component to its code
      file (`add_code_connect_map`), so Dev Mode shows the real component and props.
- [ ] A sync check kept in the repo (read-only `use_figma` script, run by hand or by an
      agent): component names and variant names in Figma against Storybook titles and
      props; tokens against `tokens/figma-tokens.json`. Reports drift; changes nothing.
- [ ] Working rule, written into `frontend/AGENTS.md` and the `lineage-figma` skill: a
      change to a part changes its Figma component and its story in the same piece of
      work; a new screen state is drawn on Screens from instances before it is built.
- [ ] Workspace `AGENTS.md`: Figma section rewritten for the new pages (ids change),
      open items 1, 2, 3, 5, 6 closed or updated; `lineage-figma` skill tables updated.

### Consistency guardrails (added 2026-12-06)

The guide `studio/frontend/docs/design-system.md` (written 2026-12-06, not committed
yet) is the one home for where things go (Figma, code, docs) and how they look and
read (colour roles, type, space, motion, icons, words). `frontend/AGENTS.md`, the
`lineage-figma` skill and the workspace `AGENTS.md` point to it. What still keeps it
from holding:

- [x] **Commit the guide** and its three pointers (studio, and workspace separately:
      the workspace `AGENTS.md` and `research/agent-scenarios.md` carry another
      session's changes; commit only the Figma pointer hunk).
- [ ] **Lint for raw values:** an ESLint rule (or `pnpm check` script) that fails on raw
      Tailwind palette colours, arbitrary hex, stock `shadow-sm|md|lg` outside
      `src/components/ui/`, and `italic`. Today: 8 stock shadows (scope-switch,
      sections-modal, and shadcn's popover, hover-card, dropdown-menu, context-menu)
      and `italic` in edit-sections-dialog, date-field, make-pipeline-modal,
      edit-pipeline-modal. Fix those first (failing check first), then turn it on.
- [ ] **Figma to code sync check** (the read-only script above), reporting: component
      names against stories, variant properties against props, parts in one and not
      the other, descriptions without a story link. Run it in phase 4 before and after.
- [x] **Tidy the `lineage-figma` skill:** node ids re-checked (recorded 2026-11-12),
      "Not designed yet" corrected (Tooltip, Popover, Dropdown Menu, Tabs are used in
      code), retired parts out of its tables, its design rules replaced by a link to the
      guide (one home). Trim the design rules in `frontend/AGENTS.md` the same way.
- [ ] **Motion as tokens:** durations (100, 150, 200 ms) and the 8 px travel are typed
      by hand; ask the owner whether they become Figma variables and tokens.
- [x] **Delete the stray macOS screenshots** (A33): `visual/**/*-darwin.png`, and add
      that pattern to `.gitignore`.
- [ ] Keep the guide true: each phase 3 fix and phase 4 move that changes a rule in it
      updates it in the same commit.

## Pull requests

All on `feat/better-answers`, so in its PR. Commits per batch: groundwork, UI stories,
parts stories and tests, screen parts and modals, then polish per batch of parts
(screenshots in the PR body). Split into its own PR later only if that PR grows too big.

Each per the workspace's "How to write a pull request"; coverage of changed files.

## Acceptance

- [ ] Guard test passes: every component in `components/**` has stories or a listed reason.
- [ ] Every story passes play and axe; screenshots approved and looked at.
- [ ] `pnpm check` and `pnpm build-storybook` pass.
- [ ] Coverage of `components/**` reported before and after; none under 80% lines
      without a reason.
- [ ] Polish findings listed; each fixed in code or in Figma, or put to the owner.
- [ ] Figma library and Storybook list the same parts, in the same groups, with the same
      states.
- [ ] Figma audit: zero detached instances and zero raw values on Screens and Components.
- [ ] Every Screens frame is built from Layout shells and library instances.

## Risks

- Screenshot volume (~250 PNGs) makes review slow; batch per PR.
- Popups and hover in stories were flaky under coverage before (plan 001); keep those
  checks in RTL where so.
- Visual runs need Docker; Figma reads need the owner signed in.
- Touching shared parts can move existing screenshots; any unplanned change is a bug.

## Unresolved questions

1. Foundations page in Storybook (phase 0): wanted, or is Figma's page enough? Kept in
   the plan until you say.
2. Figma parts retired from code: delete in Figma after the check, or keep in Archive?
3. Can you save a named version in Figma now, so page moves and deletes can go ahead?
4. Code Connect needs an Organization or Enterprise Figma plan: which plan is the Tight
   Line team on? If not, the story link in each description does the job.
5. Screens: every shipped state as a frame (many), or one frame per screen plus
   component states (fewer, less to keep in sync)?
6. Rebuild the Screens frames on the Mapbox light basemap now, replacing the yellow?
7. One sentence for "nothing found" everywhere (today "Nothing matches.", "Nothing goes
   by that name.", "No pipeline matches.")? The guide then fixes it.
8. Must a story's state names match the Figma component's variant names word for word,
   or only component and property names?
9. Motion as Figma variables and tokens, or written rules only?
10. The contrast tokens (focus ring 1.48:1, borders and selected 1.66:1): darken in
    Figma? Every part inherits them.
11. The owner-decides items of the phase 3 triage (B3, B4, B7, B11, B12, B13, B14, B17,
    B18, B25, B28, B36, B39, B40, B41; A3, A4, A9, A13, A15, A19).
