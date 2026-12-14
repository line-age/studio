---
title: "Studio: the Agent's widgets, working states and citation cards as components in Storybook"
type: feat
status: active
date: 2026-12-14
issue: line-age/studio#90
---

# Studio: the Agent's widgets, working states and citation cards in Storybook

## Overview

Build the parts designed on the redesign file's Agent page as React components in
`studio/frontend`, each with stories (one per state, play functions, axe). Invented data
only. Nothing is wired to the Agent or the chat in this plan: the parts are drawn from
props, so the Agent's side (new tools, its schema) and the swap in the chat can follow in
their own plans.

Why now: the design is approved by the owner ("ok i like this", 2026-12-14) and tracked in
line-age/studio#90. Building the parts first, in Storybook, lets them be checked beside
Figma before any Agent work depends on them, and fixes the data contract the Agent will
fill ("the Agent fills, Studio draws").

## What is designed (the source of truth)

Redesign file `JKCKbCn6zXgauIJMBfSC4I`.

| Frame | Node | What it gives this plan |
| --- | --- | --- |
| One shell, nine blocks | `115:1700` (Screens) | The shell (head, body, foot), what a tool sends, the nine blocks and two helpers |
| Motion | `114:1422` (Screens) | Six moves: working line to widget, tool tile, change in place, removing a condition, pointing at a bar, Undo |
| Charts and tables | `118:3` (Agent) | Bar (upright and lying), Area stacked with tooltip, Donut with its total, Table |
| Tools and finding information | `121:101` (Agent) | Colour by, Colour a set, Filter, Read store (a section, a list), Data activity (one fact, Changes), Context for this chat, Places along the line, composer with context, Journals, web search request, searching, a finding |
| Working states | `127:244` (Agent) | Five states, the words for 12 tools, the plan stepper, five ends of a step |
| Citation search card | `132:433` (Agent) | Search card (request, searching, done), source card (web, journals), after the press (Accepted, Declined, Out of date), nothing found, stopped, failed |

The nine blocks (`115:1700`): Conditions, Table, Bars, Columns over time, Split bar, Tick
list, Timeline, Steps, Legend and switches. Helpers: Choice, Quote. Area and Donut from
`118:3` replace Columns over time and Split bar (owner decision 2).

## What exists on `main` (2d73c7c) to build on

- Storybook 10.6.8, React 19.3; stories beside each part; `parameters: { width: "chat" }`
  is the chat at 440 (`.storybook/preview.tsx`). axe runs on every story.
- Agent parts in `src/components/`: `done-line.tsx` (icon is `"ask" | "map"` only),
  `working-line.tsx`, `step-details.tsx`, `decision-card.tsx`, `found-set.tsx`,
  `legend.tsx`, `status-word.tsx`, `load-bar.tsx`, `skeleton-thread.tsx`.
- Chat parts in `src/screens/studio/panels/`: `agent-search-card.tsx`,
  `agent-finding.tsx`, `agent-steps.tsx`, `agent-way-on.tsx`. They are what the chat uses
  today and are not changed by this plan.
- Table parts in `src/screens/studio/table/`: `cell.tsx` (Figma Cell `6:336`, Unknown as
  the word), `head-cell.tsx`, `filter-row.tsx`, `filter-card.tsx`.
- Tokens: `--agent-working`, `--agent-working-subtle`, `--state-*`. No `--chart-*`.
  `tokens.css` is generated from `tokens/figma-tokens.json` and never edited by hand.
- Icons (`src/components/icons/icon.tsx`): filter, table, history, search, layers,
  section, map, bookmark, ask and more. Missing for the design: chart, pin, colour,
  column-add, gap, label, card, journal (Figma `105:3` to `105:52` on the Icons page `1:3`).
- No chart library. shadcn's chart is Recharts with `ChartContainer` and a `ChartConfig`
  coloured by `--chart-N` (shadcn docs, `components/base/chart`, read through Context7
  2026-12-14); `components.json` is `base-nova`, so it is added with the CLI.

## Key technical decisions

- **KTD1. A pure addition.** New parts go beside the chat's current ones; no existing
  component changes behaviour. The one change to an existing part, DoneLine taking any
  tool icon, keeps `"ask"` as the default, and its existing stories pass untouched.
  Swapping the chat over is a later plan, frozen first (workspace AGENTS.md, "a pure
  refactor before the change").
- **KTD2. One shell, blocks inside it, from a spec.** `<Widget spec={...} />` draws a
  `WidgetSpec`: icon, title, a head meta (count, word, or a switch of two or three),
  one to three blocks, source, undo, at most two actions. The type lives in
  `src/data/agent/widget-spec.ts` (the API seam); the Agent's Python schema mirrors it in
  the wiring plan. The model never sends layout, colours or markup.
- **KTD3. Where the files go.** `src/screens/studio/widgets/`: the shell, the blocks, the
  charts, the search and source cards, one per file with its stories. They reuse the
  table's `Cell` and `HeadCell`, which live under `screens/studio/`, so they cannot sit in
  `src/components/` without a backwards import. Story titles `Agent/Widgets/...`,
  `Agent/Charts/...`, `Agent/Search/...`, `Agent/Working/...`.
- **KTD4. Charts are shadcn's chart.** `pnpm dlx shadcn@latest add chart` brings
  Recharts and `components/ui/chart.tsx`. Horizontal grid only, 4 px bar corners, the
  stock tooltip and legend, `accessibilityLayer` on. Colours come from new `--chart-1` to
  `--chart-5` variables made in Figma and exported with `pnpm tokens:build`, never typed
  into `tokens.css`. Unknown is never a chart colour: it is its own bar or slice in
  `--state-unknown` with the word.
- **KTD5. Rules the design sets, as tests.** Unknown is always shown, as the word, never
  a blank or a dash. Over eight rows a block ends in "Show all". At most two actions; the
  last is the way on. A foot always says where it read from. Confidence is a number from
  0 to 1, two decimals. Accept counts the ticked attributes and is off at 0. A lead is
  never offered Accept.
- **KTD6. Words per tool are Studio's.** One table (`widgets/tool-words.ts`) gives each
  tool its icon, its running words and its done words (`127:368`: Filter, Style, Column,
  Store, Count, Places, Journals, Web, History, Help, Map). The Agent names the tool and
  the numbers; Studio words the line.
- **KTD7. Motion.** CSS transitions, 150 to 200 ms, ease out, at most 8 px, a plain fade
  under `prefers-reduced-motion` (Figma section 32 D). View transitions only if the
  installed React exports `ViewTransition` (frontend AGENTS.md); no canary.
- **KTD8. Widths.** A widget fills the chat column; stories render at `width: "chat"`.
  The 336 and 388 in Figma are the sketch's chat, not a fixed width.

## One pull request, in commits

One PR in `studio` (workspace AGENTS.md, "one pull request per piece of work"), read
commit by commit. Worktree off `origin/main`; `pnpm check` in the Playwright image
(`frontend/scripts/visual.sh`) and `agent/scripts/check` before pushing; coverage of
changed files in Testing; screenshots of the stories beside the Figma nodes. It closes
the design part of line-age/studio#90.

### Before the first commit, in Figma

- Bring `main`'s palette (#88, #89) into the redesign file's `Color` variables, then add
  `chart/1` to `chart/5` (decision 5). Check: an export with `pnpm tokens:build` on `main`
  before the chart variables changes nothing in `tokens.css`.

### Commit 1. Refactor: "way on" is "next step" (decision 4)

- `agent/src/flows/ways_on.py` to `next_steps.py`, `WayOn` to `NextStep`,
  `agent-way-on.tsx` to `agent-next-step.tsx`, and the story title. The recorded action's
  kind `"way"` is still read, so a thread saved before the rename opens as it did; new
  turns write `"next_step"`.
- A pure refactoring: every existing test passes unedited, plus one test that a thread
  recorded with `"way"` still reads. Figma section 34 renamed to match.

### Commit 2. Foundations: tool icons, tool words, chart colours

- Icons chart, pin, colour, column-add, gap, label, card, journal from the Icons page into
  `icons/icon.tsx`; `icon.stories.tsx` shows them.
- `DoneLine` and `WorkingLine` take any icon name; default unchanged.
- `widgets/tool-words.ts` (KTD6), with a test per tool that both lines read as Figma has
  them.
- `--chart-1` to `--chart-5`: exported from the redesign file after the Figma step
  above, with `pnpm tokens:build`; `pnpm tokens:check` passes and the diff of
  `tokens.css` adds the five and changes nothing else.
- Tests: every existing DoneLine and WorkingLine story passes unchanged; a new story per
  tool icon.

### Commit 3. The shell and the blocks that are not charts

- `widgets/widget.tsx` (shell, `115:1700`): head with the tool tile (the icon on
  `--agent-working-subtle`; while running, the mark lit in turn), title, meta; body; foot
  with source, Undo and up to two actions. States: loading (from the working line), ready,
  changed in place, folded after Undo, past (after a reload: no Undo).
- `widget-spec.ts` (KTD2) and `widgets/blocks/`: Conditions, Table (Cell and HeadCell,
  up to eight rows and four columns, then Show all), Tick list, Timeline, Steps, Legend
  and switches, and the helpers Choice and Quote (a source's words on a thin rule, the
  page under it, the match in bold).
- Stories compose the widgets of `121:101`: Colour by, Filter (place, first seen), Read
  store (a section, "Owned by Harlow Gas"), Data activity (one fact; Changes with Today
  and Week), Context for this chat, Places along the line, Journals. Marked "not decided"
  (decision 3): Colour a set, the Unknown switch in Filter, map view and edition in
  Context for this chat. Plus "Data nobody designed for": one spec with Bars and Table
  together (the story is added in commit 4, with Bars).
- Play functions: remove a condition and the count follows; tick a place; switch Today
  to Week; Undo folds the widget to one line; Show all appears at nine rows, not at eight;
  a spec with three actions is refused (type error and a runtime guard).

### Commit 4. Charts

- shadcn chart added (KTD4); Recharts version and its size go in the PR's Dependencies.
- `widgets/charts/`: Bars (upright and lying down), Area (stacked, per edition, tooltip
  with the edition and km), Donut (parts of one whole, the total in the middle). Each with
  the head's "Chart | Table" switch showing the same rows as a Table block, and "Select n"
  in the foot.
- Stories: the four widgets of `118:3`, Unknown as its own bar or slice, one value only,
  an empty set ("Nothing to count"), a long label cut with its full name on hover.
- Play: switch to Table and back; point at a bar and the others dim (motion 5); keyboard
  reaches each bar (`accessibilityLayer`).

### Commit 5. Working states

- `WorkingLine` with the tool's running words; the plan stepper (`127:667`): numbered
  steps, the one under way lit, done ones ticked, the stop.
- The five ends (`127:801`): Done with Undo, Nothing found with Widen, Stopped with Go on,
  Failed with Try again, Cannot with its one fix. As DoneLine kinds, not a new line.
- Stories: each state of `127:248`; the three chats of `127:667` as a composed story.

### Commit 6. The citation search card and the source card

- `widgets/search/search-card.tsx` (`132:437`): request ("Waits for you"; Looks for,
  Section, Years, Towns, Where), searching (timer, the latest steps, Stop), done
  ("2 sources · 1 lead"); and `132:774`: nothing found, stopped, failed.
- `widgets/search/source-card.tsx` (`132:644`): "Source found" with section and code;
  the "Found in" band (icon, title, place and detail, Open); the quote; the attribute
  table (tick, Attribute, Proposed or Would be, In store, Confidence); one Checks line;
  foot "Saves n, cited to this page", Decline, Accept n. After the press: Accepted (Undo,
  Show in History), Declined, Out of date (Compare).
- Stories: from the web for three attributes; from the journals for one; a lead (0.41,
  no Accept); every after-press state. Marked "not decided" (decision 3): "Stop after the
  journals", "Go on from source 5", "Search from this" on a lead.
- Play: untick one and the button reads Accept 1; untick all and it is off; Decline
  calls `onDecline`; Accept calls `onAccept` with the ticked attributes only.

### Commit 7. Motion

- The six moves of `114:1422` on the parts above (KTD7), each in a story that plays it.
- Check by hand in Storybook at normal and reduced motion; tests cannot freeze timing.

## What tests do not cover

What a chart draws, layout at 440, the motion's feel. Checked by hand in Storybook
beside each Figma node, before and after, and shown in the PR's screenshots.

## Not in this plan

- The Agent's side: counting by a fact, rows for a table, reading history, map context,
  corpus search, more attributes for cite, style by a fact or a set. Each widget's data
  needs one of these; they get their own plan.
- Putting the widgets in the chat and retiring `agent-finding.tsx`,
  `agent-search-card.tsx`, the found set and the way-on rows (freeze first, KTD1).
- Writing to store on Accept.

## Owner decisions (2026-12-14)

1. **Widgets go in the chat; they replace R27** ("no large cards", #86). Done lines stay
   for steps. R27 is rewritten in `research/studio-layout.md` and #86, and the redesign
   note in `frontend/AGENTS.md` ("the Agent speaks in done lines, waiting rows and one
   working line") is updated in the wiring plan, when widgets reach the chat.
2. **Area and Donut replace Columns over time and Split bar.** The blocks stay nine:
   Conditions, Table, Bars, Area, Donut, Tick list, Timeline, Steps, Legend and switches
   (Bars, Area and Donut as charts), plus Choice and Quote.
3. **The undecided additions are built, marked "not decided"** in their story names and
   docs: Colour a set, the Unknown switch in a filter, map view and edition as context,
   "Stop after the journals", "Go on from source 5", "Search from this" on a lead. Nothing
   of them reaches the chat until the owner decides each.
4. **"Confidence"** wherever a person reads it (0 to 1, two decimals), not "How sure".
   **"Way on" is renamed "next step"** (commit 1).
5. **Figma catches up with `main`'s palette first** (#88, #89), then `--chart-1` to
   `--chart-5` are added there and exported. Figma stays the source of the tokens.
6. **Accept is accepted directly, no inbox step.** One press writes the claim as
   accepted, found by cite and accepted by the person, cited to the page. The inbox no
   longer holds cite findings. This is built in the wiring plan; here it sets the
   after-press words ("Accepted", "Show in History").

## Sources

- line-age/studio#90 (the design), #86 (the redesign brief), #79 (the app mark).
- Workspace `research/studio-agent-analysis.md` (requirements, change log, the gap list
  of 2026-12-14).
- `studio/frontend/AGENTS.md` (story rules, skills: `lineage-figma`, `shadcn`,
  `composition-patterns`, `react-view-transitions`, `web-design-guidelines`).
- shadcn chart, base: ui.shadcn.com/docs/components/base/chart.
