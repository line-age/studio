---
title: The Agent page of the redesign, what is left
type: feat
status: active
date: 2026-12-14
origin: docs/plans/2026-12-14-002-feat-agent-widgets-in-chat-plan.md
---

# The Agent page of the redesign: what is left

Figma: redesign file `JKCKbCn6zXgauIJMBfSC4I`, Agent page `118:2`, four boards: charts and
tables `118:3`, tools `121:101`, working states `127:244`, citation search card `132:433`.
Read 2026-12-14 against `feat/agent-in-chat` at `612a153` (+ `4edb855`). Same PR,
line-age/studio#92 (the owner: everything on one PR). Units keep plan 002's C numbers where
they exist.

## Built so far

- C1 to C3: the widget contract (version 5), the chat draws a widget, Chart | Table switch.
- C9: `count_sections` (bars, area over editions, donut of how known), gap table with
  Select; every widget drawn whether the model names it or not (`d098e73`); miles
  (`4e0c924`).
- C11 (part): colour by a fact, colour a set in the colour asked, fade, Undo, legend
  circles, "Colours from the chat" in the map key (`3f209cc`, `612a153`).
- The Agent finds a size as the row shows it (`4edb855`).

## Build from the parts studio#91 made (the owner, 2026-12-14)

Every board already has its parts, with stories, from studio#91. A unit wires them into the
chat and adjusts them to Figma; it never draws a second copy. Before building anything, look
in `frontend/src/screens/studio/widgets/` (`widget.tsx`, `blocks/`, `citation/`,
`plan-steps.tsx`, `step-end.tsx`) and `frontend/src/components/` (`working-line`,
`waiting-line`, `done-line`).

| Board | Part | In the chat |
|---|---|---|
| 118:3 charts and tables | `bars-block`, `area-block`, `donut-block`, `table-block` | yes (W) |
| 127:244 working states | `plan-steps`, `step-end`, `working-line`, `waiting-line`, `done-line` | yes (C4) |
| 121:105 style | `set-colour-block`, `legend-block` | yes (C11b; a second copy was drawn, then folded in, `04165b7`) |
| 121:246 filter | `conditions-block` | yes (C9b) |
| 122:140 read store | `facts-block`, `table-block` | yes (C10a) |
| 128:429 data activity | `timeline-block`, `bars-block` | C10, building |
| 122:291 context from the map | `context-block`, `tick-list-block` (places) | not yet (C12, C14) |
| 122:430 journals and the web | `quotes-block`, `quote`, `steps-block` | not yet (C13) |
| 132:433 citation search card | `citation/search-card`, `citation/source-card`, `card-frame` | not yet (C5, C6). The chat still draws the older `panels/agent-search-card.tsx` and `agent-finding.tsx`: C5 and C6 replace those with the #91 cards, not a third version |

## W. Widget polish, against `118:3` (do first)

Today's widgets work but do not look or act as `118:3` draws them.

| # | Gap | Figma says |
|---|---|---|
| W1 | Bars are list rows with hairline bars | shadcn Bar Chart (Recharts under ChartContainer): upright bars with value labels when names are short, lying down when long; grid lines only, 4 px corners |
| W2 | More than seven groups all drawn | At most seven bars; the rest fold into "n others"; Unknown never folded, always its own bar, last |
| W3 | Unknown bar pale | Unknown bar in the Unknown orange with its word |
| W4 | Foot is a long rule line | Foot: short source ("From store · every section", "km as drawn") left, one action right: Select n / Open 1950 / Search one |
| W5 | No pointer behaviour | Pointing shows the stock tooltip and lights the sections on the map; a click selects (bars, donut parts) or opens the edition (area) |
| W6 | Donut centre and head | Centre: the cited count and its share ("1,640 cited · 71%"; under 1% never 0%); "2,324 sections" in the head, right; legend with numbers; foot Search one + Select n |
| W7 | Area | Stacked, points at real years, stock tooltip, legend under, Unknown the top band |
| W8 | Table | Built from the screen's HeadCell and Cell (type badge, 32 px head, 30 px rows, key column tinted), summary line (Unknown count, sums), at most eight rows then "Show all n" |
| W9 | Shell | 336 wide, tool icon and title, Chart | Table switch on every chart |
| W10 | Duplicates | One widget per content (`WidgetSpec.id`); the same count twice draws once |

Files: `frontend/src/screens/studio/panels/agent-widget.tsx`, `components/widget/*`,
`agent/src/worked_out/counts.py` (fold, order), `widget-spec.ts` and `widgets.py` if a
field is added (contract stays 5 if only optional fields). Tests: stories per block state
(play: point, click selects), RTL for select through chatView with Undo.

## C4. Working states, `127:244`

- One working line at the bottom of the thread: the mark lit line by line, words in the
  Agent's purple, "esc to cancel". States: Thinking ("Still thinking" after 8 s), Planning
  n steps, Using a tool (tool icon + words from the table in board 2, a count when there is
  one), Reading the result (only past 400 ms), Waiting for you (still mark, no Esc).
- A plan when more than one tool: "Plan n steps", each ticks off and leaves its done line.
- Every step ends in one of five lines: Done (icon, what happened, one action: Undo, Show,
  Select, Open, Show again), Nothing found (Widen), Stopped (Go on), Failed (Try again),
  Cannot (fixed line).
- Words per tool (board 2): Filter, Style, Column, Store, Count, Places, Journals, Web,
  History, Help, Map. One file holds them, beside `TOOLS`.
- Agent: the graph's `steps` state carries the state and tool per step (C2 made room).
- Tests: RTL on the thread for each state and each end; a story per line.
- Built (agent `e75b301`, frontend after it): every state of the line, the plan when the
  model asks for more than one tool at once (they run together, so they tick off together),
  each ended tool's line (done or failed), Stopped with Go on, Waiting for you under a card
  that waits. The plan is saved with the reply and stays above the answer folded as "n
  steps, done" (a planned step that never ran reads stopped); the tools' own lines are live
  only. Nothing found built 2026-12-18 (`e6d848a`): a tool
  whose kept sets are all empty ends "Read store: nothing found", with no Widen (a live
  line goes with the answer, so a press would ask in the middle of a question); a done line's word (Undo, Show) during the run waits for the widget
  units. The custom stream was tested offline only: no question was sent to a running Agent.

## 121:101, the tools board

| Unit | Board part | What is missing |
|---|---|---|
| C11b | 1. Change the style | The **Colour by** widget as a control: Owner / Diameter / First seen tabs, the six colours then "n more", Unknown dotted orange, toggles "Hide lines traced as gone" and "Label each line with its diameter", Undo and Reset. The **Colour a set** widget: set chip, the colour dots to pick, Fade toggle, Select n. Built: both widgets as live controls in the chat (`widgets/colour-by-widget.tsx`, `widgets/colour-set-widget.tsx`, made by `panels/agent-colour.tsx`); by a fact, the map's six line colours (Figma's, `PALETTE`) then "n more owners" in the sixth; a set's dots are the same six, and a colour named by word (red) beside them; both widgets draw the #91 blocks (`LegendBlock`, `SetColourBlock`), which now take any line colour (contract `LineColour`). Not built: "Hide lines traced as gone" (the map draws no line traced as gone outside a proposal being read, so nothing is behind it). Fade's note says what the map does (the rest drawn faint, in grey), not Figma's "at a third of their strength". Kept across a reload since 2026-12-18, per network in this browser (`studio.chat-colour`); its Undo is not. |
| C9b | 2. Build a filter | The **Filter** widget: conditions as sentences, each removable, "+ Add a condition", Unknown note with "Keep sections with Unknown", n of total, Undo, Open in Filters, Select n. Today: a done line only. Places conditions (near, crosses) wait for C14 |
| C10a | 3. Read store | A **section card** widget (facts with sources, Cited/Proposed/Unknown counts, Show on map, Search for a fact) and a **sections table** widget (Select, Show all). Today: text answer |
| C10 | 4. Data activity | **Who changed one fact** (accepted, proposed, rejected, with sources, Show in History) and **Changes** over Today / Week / Month (stacked bars by day, bars per person, Select). Read from claims; store's `/history` is not needed (the owner: "we already have claims") |
| C12 | 5. Context from the map | **Context for this chat** (selection, map view, editions shown; each removable; Pick on the map; Clear) and the same three as chips in the composer. Sent with the next question only | **Built 2026-12-18 (`5f759e1`), as the owner chose: the selection (as before, Ask and #) and the map view as a composer chip ("Around Tulsa", Mapbox reverse geocoding; "This part of the map" without a token), sent as `map_view` and said back by the Agent; no editions. The "Context for this chat" card (above the message box while the question carries a section or sections are being picked; × per thing, Clear) and Pick on the map (a click adds a section to the question or takes it off; the selection is untouched; Done or Esc ends it) built 2026-12-19 on the owner's word.**
| C14 | 5. Places along the line | Places widget (town, county, state, river; ticked ones used in search; Show on map, Use in search). Needs the places data; store branch `feat/agent-writes-history-places` (PR #20 closed) |
| C13 | 6. Journals and the web | **Journals** widget (passages, terms as chips, Narrow, Show all) from corpus, free; the web search card below |

## C5, C6. The citation search card, `132:433`

**Status 2026-12-18.** C5 built (`3d99db3`): the chat's search is studio#91's
SearchCard, request to end; Studio works out the fact, its value and the code, so
the Agent's contract is unchanged. **C6 waits for store:** Accept as one write
(`found_by` on a person's bundle) and adding a source to a claim are on store branch
`feat/agent-writes-history-places`, whose PR (line-age/store#20) was closed unmerged on
2026-12-14. The owner will open a store PR later (2026-12-18); C6 starts once it is
open. The same branch serves C10's Changes (`/history`) and C14's places.

- A. One search card, three states: the request (Given: years, towns, pipeline; Where, in
  order: our journals (free) then the web (paid); "Stop after the journals if they answer";
  Not now / Search), searching (steps per place, progress, "Show all n steps", Stop),
  done (one line per place, What cite did, Search again).
- B. One card per source found: the page's words, every attribute it speaks for with what
  store holds and the confidence, ticks, Decline / Accept n (Accept saves the ticked ones,
  cited to this page; KTD4 to KTD6 of plan 002); a lead (below the cut-off: Dismiss, Search
  from this); after the press: Cited (Undo, Show in History), Declined, Out of date
  (Compare).
- C. Nothing found (ways on: Widen the years, Change towns, Set it by hand), Stopped (Go on
  from source n), Failed (Try the web again).
- Journals need corpus (C13); until then the card says the journals are not searched yet.

## Order (one PR, a commit per unit)

1. W1 to W10, widget polish. 2. C4 working states. 3. C11b and C9b (style and filter
widgets). 4. C10a, C10 (read store, data activity). 5. C5, C6 (search card). 6. C12
(context). 7. C13, C14 when corpus and places are reachable. 8. C15 paid re-record, only
after the owner's yes with its cost.

Each unit: freeze first where it reshapes code (workspace AGENTS.md), stories and RTL,
`agent/scripts/check` and `pnpm check`, coverage of changed files.

## Not covered by tests

How a chart looks against Figma, motion of the working line, map lighting on hover: checked
by hand in Storybook and the browser, on the sample.

## Unresolved questions

1. Bars where Unknown dwarfs the rest (local store: 119,639 mi Unknown, 37 and 135 known):
   Figma keeps Unknown as a bar. Keep, or break the scale, or a log scale?
2. Counts read the whole network; the screen shows a view and filters (93 of 2,324).
   Should a count follow the screen by default?
3. "Blue" draws chart-2, close to the selection blue. Enough? Tokens for teal, pink, brown?
4. Places (C14): reopen the store places work (PR #20 closed) or another source?
5. Corpus (C13): which corpus host for local work; staging only has one journal.
6. C15: when to run the paid re-record, and its budget.
