---
name: lineage-figma
description: Project facts for turning the Lineage Figma file into code in this app. Use whenever building or changing a component or screen from Figma, refreshing design tokens, checking the UI against the design, or when a Figma node id, page, component name or token name for this project is needed. Holds the file key, page and component ids, the Figma to code naming rules, and the deliberate departures from shadcn.
---

# Lineage Figma: project facts

The Figma file is the reference. Code follows it. If code and Figma disagree, Figma wins
unless the difference is listed under "Deliberate departures" or the user says otherwise.
Do not change the Figma file to make code easier without asking.

Where a sketch, a screen, a flow, a component or a token goes in Figma and in code,
and which colour, type, spacing, motion and words to use, is `docs/design-system.md`
in this app. Read it first; this skill holds the file's facts.

This skill holds what the general Figma skills cannot know. For how to read a design into
code use the Figma plugin skill `figma-design-to-code` (required before
`get_design_context`). For how to write to the file use `figma-use`. For shadcn
components use the `shadcn` skill in this directory.

## The file

- File key: `hbofXZlZNRK4L1MbG7wQsf` (the first file; the redesign file
  `JKCKbCn6zXgauIJMBfSC4I` wins where they differ, see Tokens). The person signs in to Figma themselves; never ask
  for or store a token.
- Node ids below were recorded on 2026-11-12; the library tables were checked against the
  file on 2026-12-06. An id can go stale. If a lookup fails, find
  the component by name on the library page; do not guess an id.

| Page | Id | Holds |
| --- | --- | --- |
| Studio | `24:2` | The screen (frame `24:3`, 1728 x 1000) and state panels: Filters `37:135`, Agent `24:319`, search results `45:99` |
| Components 2 (shadcn) | `58:2` | The library. Doc frame `75:113`, inventory table `77:113` |
| Foundations | `13:2` | Colour, type, shadows, scale. Can lag behind the variables; the variables are the source |
| Icons | `14:2` | Our own icon set |
| Page 1 | `0:1` | The owner's original frame. Never touch |

Other pages (Controls, Domain, Studio reference, Measurements, Slides) are superseded.
Do not build from them.

## Tokens

- Source since 2026-12-13: the **redesign file** `JKCKbCn6zXgauIJMBfSC4I` (line-age/studio#86),
  collections `Color` and `Scale`, text styles `text/*` and the effect style
  `shadow/float`. Its variables have semantic names of their own (`text/muted`,
  `surface/band`, `accent/default`); Studio keeps its CSS names where the meaning
  matches, so components did not need renaming.
- In code: `tokens/figma-tokens.json` (what was read) and `src/styles/tokens.css`
  (generated). Never edit `tokens.css` by hand. Each entry's `from` names the redesign
  variable it takes its value from; an entry that says `kept` has no redesign
  variable yet and keeps the first file's value (`hbofXZlZNRK4L1MbG7wQsf`).
- Muted text is `#5a6e83`, darker than the file's `#7c91a5`, so it reads at 4.5:1 on
  white, the band, a field's fill and the blue tint (the owner, 2026-12-13). The
  word Unknown (`#c2570c`) is 4.5:1 on white only and is never text on the band.
  `contrast.guard.test.ts` checks both.
- Fields are filled: `--input` is the fill (`surface/input`), not an edge. The focus
  ring (`--ring`, the accent) is what must reach 3:1.
- New roles: `band`, `hover`, `off-foreground`, `dark`, `dark-raised`,
  `state-proposed`, `agent-working`, `agent-working-subtle`.
- Tailwind names derived from them:
  - colour: `bg-primary`, `bg-band`, `text-state-unknown-foreground`, `border-border-subtle`
  - radius: `rounded-sm` 3.5, `-md` 6, `-lg` 7, `-xl` 10.5, `-2xl` 14 (the bubble and
    the choice pill)
  - sizes: `h-control-2xs` 20, `h-control-xs` 24, `h-row` 28, `h-table-row` 30,
    `h-table-head` 32, `h-bar` 36, `h-topbar` 40; widths `w-agent` 360,
    `w-panel-left` 264 (the left list), `w-panel-right` 320, `h-table` 300 (the
    table drawer), `w-card` 232. The older `control-sm` 28, `control` 32,
    `control-lg` 36, `rail` and `panel-header` stay until the parts using them go.
  - text styles: the redesign's `text/heading` is `type-heading` (also `type-title`,
    `type-body`, `type-body-strong`, `type-label`, `type-label-strong`, `type-meta`,
    `type-micro`, `type-micro-strong`, `type-badge`, `type-display`). The older
    `type-ui-*` names stay, sized to the redesign (`type-ui-sm` is 13/18 like
    `type-body`). Use a `type-*` utility, not a size class plus a weight class. They
    are `type-*` and not `text-*` on purpose: `cn()` would merge `text-*` with a text
    colour and drop one
  - shadows: `shadow-float` (the redesign's), `shadow-panel`, `shadow-popover`,
    `shadow-map-control`, `shadow-focus-ring`
- Tints are their own tokens with alpha in the value (`destructive-subtle`,
  `topbar-hover`). Do not build a tint with an opacity modifier when a token exists.

### Refreshing tokens

1. Read the variables with a read-only `use_figma` script on the redesign file: every
   variable in `Color` and `Scale` (name, type, value resolved through aliases), every
   `text/*` text style, every effect style.
2. Write the values into `tokens/figma-tokens.json` against the CSS names their
   `from` names; set `readAt`. A new redesign variable with no CSS name yet gets one
   named after it (`surface/band` is `--band`).
3. `pnpm tokens:build`, then `pnpm tokens:check`.

## Components: Figma name to code

Drawn in this file but no longer in code (removed 2026-12-27, the redesign has no use
for them): TopbarButton, Breadcrumb, MapControl, ToolPalette, Bubble, Marker, ListHeader,
TreeItem, StatusBar, ListGroupHeader, GroupLabel, LineKey, LayerRow, PanelFooter.

Standard controls follow shadcn **base-nova** (Base UI). Add them with the shadcn CLI,
then theme through tokens. The Figma name tells you the shadcn component.

| Figma component | Node | In code |
| --- | --- | --- |
| Button | `58:102` | shadcn `button` |
| IconButton | `58:152` | shadcn `button`, `size="icon*"` |
| TopbarButton | `58:164` | `button` variant on the dark top bar; ours |
| Kbd | `58:3` | shadcn `kbd` |
| Input | `58:187` | shadcn `input` |
| Select | `58:197` | shadcn `select` |
| Checkbox | `58:206` | shadcn `checkbox` |
| Switch | `58:212` | shadcn `switch` |
| SwitchRow | `80:492` | retired: not in code |
| Radio, RadioItem | `80:327`, `80:349` | shadcn `radio-group` |
| Badge | `58:228` | shadcn `badge` plus our variants `unknown`, `cited`, `ai`, `note` |
| Breadcrumb | `80:311` | shadcn `breadcrumb` |
| MapControl | `81:492` | shadcn `button-group` |
| ToolButton, ToolPalette | `81:514`, `81:518` | shadcn `toggle-group` |
| LoadBar | `93:453` | shadcn `progress` |
| Composer, Bubble, Marker, Attachment | `81:463`, `81:336`, `81:332`, `81:359` | shadcn chat (see `shadcn/rules/chat.md`) |

Lineage parts, with no shadcn equivalent. Build them from the controls above and tokens:

| Figma component | Node | Figma component | Node |
| --- | --- | --- | --- |
| StatusLabel | `61:51` | RailItem | `61:83` |
| PanelHeader | `61:111` | ListHeader | `61:113` |
| PipelineRow | `61:185` | TreeItem | `61:223` |
| AttributeRow | `61:267` | StatusBar | `80:353` |
| ListGroupHeader | `80:359` | SearchResult (retired) | `80:397` |
| Hint | `80:401` | GroupLabel | `80:406` |
| LineKey | `80:422` | LayerRow | `80:476` |
| LegendItem (retired) | `80:496` | PanelFooter | `80:503` |
| Pin | `81:369` | Note | `81:373` |
| ProposalLink | `81:408` | MapLabel (retired) | `81:545` |
| MapHandle | `81:553` | ProposalCard | `81:621` |
| Citation (retired) | `81:625` | SelectionBar | `172:553` |
| TourCard | `201:601` | TourHighlight | `201:602` |

Not in code (deleted 2026-12-06, nothing used them): SwitchRow, SearchResult, LegendItem,
MapLabel, Citation; and ProposalCard (deleted in a4de500: the inbox decides on the chat's
card). Never built: MapHandle, TourHighlight. Their Figma components wait to be retired in the Figma cleanup; build
again from Figma if a screen needs one.

Naming in code: the React component keeps the Figma name (`PipelineRow`); the file is
kebab-case (`pipeline-row.tsx`). Figma variant properties become props of the same name
in camelCase. A Figma `State` variant (hover, pressed, focus) is CSS state, not a prop;
`selected` and `disabled` are props.

Each Figma component's description holds its usage note. Read it before building.

## Deliberate departures from shadcn

These are intended. Do not "fix" them back to shadcn defaults.

- The active map tool uses a light blue tint (`primary-subtle`). The active rail item
  and pressed toggles (follow the map, table) use the grey chip (`sidebar-accent`,
  `accent`), in code and in Figma's RailItem `61:83` (owner, 2026-12-12; plan 008, A9).
- Pipeline rows are a flush list with dividers, not rounded blocks.
- Row meta text is 12px.
- The rail shows labels under its icons.
- Hover and pressed colours are tokens (`primary-hover`, `primary-pressed`,
  `secondary-hover`, ...), where shadcn uses opacity. The stock `button` still uses
  shadcn's opacity; align it when the controls are themed.

## Rules the design serves

They are in `docs/design-system.md` ("How things look"): Unknown's one mark, state
colours with their word, the AI only proposes, invented sample data, nothing of
Mapbox's. Read them there; this skill does not repeat them.

## What is built in code

As of 2026-11-12 the Studio screen (`24:3`) and its three state panels are built in
`src/screens/studio/`, read-only, on fixture data. Lineage parts are in
`src/components/`, icons in `src/components/icons/icon.tsx` (path data copied from the
Icons page). Not built, because nothing on the screen uses them: MapHandle, TourHighlight. Citation
and ProposalCard were deleted (see above).

Help is drawn in section "9. Help" (`202:6267`) of the Studio page: the tour on the
Sections list (`202:6268`) and on the map (`202:6377`), and the Help dialog on one area
(`202:6474`) and on Words (`202:6608`). The tour is a `TourHighlight` ring round the
area, the `overlay` colour over the rest, and a `TourCard` beside it (variants first,
middle, last). In code: `src/screens/studio/help/`. The Words frame shows seven words;
the app adds the four statuses.

Selecting several things is drawn in section "8. Selecting several things" of the Studio
page (2026-11-13): several sections of one pipeline `173:5367`, several pipelines
`173:5859`, a Lasso loop across two pipelines `173:6456`.

Where code knowingly differs from the Figma frame:

- Ends and cuts store proposes (`211:8081`, `211:8327`, `213:8036`) are built, read
  only. The proposal is told in words with the tool and the score; under it the
  ProposalLink reads "Ask the Agent about this" (section 11), and "Find a source" is
  left out. A Citation shows its role on
  the right of its row ("Shown on", "Not on", "States") and, opened, Edition, Where,
  Quote and File; the frame's Supports, Kind, Dated, How, Link, Added and "Copy
  reference" rows are left out because the data does not hold them. The row badge is
  the `ai` Badge reading "1 proposal", as on any claim, not the `proposed` variant. The
  line traced as gone is drawn in `map/proposed`, dashed.

- The map is a live Mapbox light basemap, not the yellow fill. Lines use the `map/*`
  tokens. The selected halo is `map/selected` at 25% opacity, 9 wide, as in the frame.
- When a pipeline is selected and no section is, all its sections get the halo. Figma
  only shows the single-section case.
- "Edited 4 minutes ago" in the top bar is left out: the data holds no edit time.
- The Area switch says "The list follows the map"; the frame says "table", and the table
  is not designed.
- The selection is a set of sections and may span pipelines. Left list: a click selects
  one pipeline, its box adds or removes it (partly selected shows a dash), Shift-click
  adds a run, the header box selects all shown or none. Right panel: with several
  pipelines the sections are grouped under a ListGroupHeader per pipeline and the header
  reads "3 pipelines"; a footer states the size.
- The map palette shows Select and Lasso only. Lasso draws a freehand loop; every
  section it touches is selected (Shift adds). A small bar at the top centre of the map
  (`SelectionBar`, shown after every selection made on the map) states the size and has "Ask the Agent", which opens the Agent panel
  with the selection attached and the cursor in the message box. A click on a line adds that
  section to the selection, a click on a selected line takes it off, and a click on
  empty map steps the selection back.
- Agent attachments are one chip per pipeline ("Whole pipeline", "3 of 6 sections"); a
  single section shows under its own name.
- Search narrows the same pipeline list (same rows) and lists the sections it found
  under each pipeline; a section row opens that section. It searches inside the filters
  in force, with a bar to widen to the whole edition. The word "unknown" finds sections
  with Unknown claims ("unknown owner"). The grouped SearchResult layout of frame `45:99`
  is not used.
- The rail follows shadcn SidebarMenuButton in its icon size: a flat 32 square behind the
  icon, `sidebar-accent` on hover and when open, label below in medium; no blue tint.
  Filters shows a dot when filters are applied; Agent shows a purple dot when
  proposals are waiting. The numbered note badge is gone.
- The list and the Agent each keep their own width. Both side panels can be dragged wider
  (`ResizeHandle`); the width is kept in the browser.
- Right click on a pipeline row, a section row or the map offers Ask (after Edit and the
  changes the item allows): the item goes to the Agent chat as an Attachment. The menu is stock shadcn
  Context Menu.
- The edition label at the bottom left of the map is removed (the Filters panel and the
  list badges say the edition).
- The right panel is shown only while something is selected (no "Nothing selected"
  state on screen). A click on empty map steps the selection back, then clears it. Both
  side panels slide over 200 ms.
- The filters have criteria Figma lacks: "Company" (shadcn Combobox, multiple: type to
  find, chosen ones are chips; values from the Owner attribute), "Build date" (from and to, each a `YearPicker`: shadcn Popover with a grid of twelve years) "Added to Lineage" (From and
  To fields, drawn like Build date, that open one shadcn Calendar in range mode, over the section's `addedAt`) and "Unknown in", a
  checkbox per attribute with counts (shadcn Checkbox). A pipeline passes
  when one of its sections satisfies all of them. It narrows the list and the map, shows as a badge in the
  list, and is cleared by "Clear all".
- The breadcrumb is the app name, then the selected pipeline, then the selected section;
  earlier crumbs step back. The network name is not shown (owner, 2026-11-12); Figma
  shows app and network.
- One button hides both side panels, the way Figma's own "minimize UI" does (owner,
  2026-11-13). Every left panel's header ends with the `panel-left` icon (Icons page,
  `137:2017`): it hides the left panel and the properties panel together.
  The rail stays. While they are hidden the same icon floats at the top left of the map
  (a `MapControl`) and brings both back; so does any rail item, the search button and
  "Ask the Agent". The open panel's own rail item hides both as well. A new selection
  does not bring them back. The properties panel has no button of its own, and the top
  bar has none. Figma shows the hidden state as frame `137:2050` on the Studio page,
  linked both ways in the prototype. `panel-right` is in the code's icon set but unused
  and not on the Icons page. The Mapbox logo moved to the
  bottom left of the map so the floating button does not cover it.
- The table button, the "Scanned map" layer row and the draw tools after Lasso are
  hidden until they do something. The filter badges under the search box each carry a
  remove button (`FilterChip`) and the row shows only filters that are set; the edition
  year and "All pipelines" badges are gone.
- Notes are off the map for now (owner, 2026-11-12): no note pins, no "Note pins" layer
  row, no note count in the Agent header. The fixture still holds notes and the Agent
  conversation still shows the ones it mentions.
- The filter icon and each filter chip above the pipeline list carry a tooltip (stock
  shadcn Tooltip) that says what the filter does.
- Zooming the map to a clicked pipeline does not narrow the "in view" list; the list
  follows only when the person moves the map, opens a search hit or goes home.
- Build date pickers run up to the current year.
- On the map a click selects one section; Cmd on a Mac, Ctrl elsewhere, held with the
  click adds a section or takes a selected one off (the owner, 2026-11-15). A
  quiet line at the top centre of the map says so while exactly one section is
  selected ("Hold Cmd to select several"): no border, the key as a Kbd.
- These were asked for by the owner on 2026-11-12 ahead of Figma. Figma needs updating.
- Section status and navigation are designed: Studio page, section 7 (`153:4044`). List
  with status counts `153:3446`, the same with no pipelines `153:3712`, filters on
  `156:4511`, filters open in place `156:4607`, compact rows `168:5347`, Settings dialog
  `154:3780` (Settings is gone from the app); screens `154:3907`, `154:4044`, `156:4723` (filter button and layers
  menu) and `168:5659` (the list widened into a table). The Editions and Filters panels
  are gone from the app, and there is no edition select: the list and the map show the
  whole network.
- Built without a drawing, to be added to Figma: the table button in the list header,
  the "List follows the map" button on the map, the `layers`, `in-view` and
  `arrow-left` icons, the Sufficient badge (outline), the bar that splits a row by
  status, and section rows under a first-seen group.
- No minimum page width: the map takes the space the panels leave, so the right panel is
  always at the window edge. The frame is drawn at 1728 wide only.
- The Mapbox logo sits top left and its attribution bottom right, as its terms require.

Section "13. What surrounds a section" (`260:10851`, drawn 2026-11-14, built) is the Agent's
answer: frames one section `260:10852`, several sections `261:10944`, working
`261:11140`. Built from stock parts only, after the owner turned down new components:
the chain of thought and "Used n sources" are shadcn Collapsible (added with the CLI);
source pills are Badge `secondary` with the source icon; sections are links in the text;
"Worked out" and "Lead, not in store" are a grey prefix. The `history` icon (Icons page
`14:106`) was added to the code's icon set for the step under way.

## Not designed yet

The claim detail area was drawn as a first draft, docked at the bottom of the right panel
(Studio page frames `112:566`, Unknown claim with a proposal waiting, and `112:786`, cited
claim). It is built instead as the fact window (`src/screens/studio/citation-dialog/`),
which does not dock.

Section "11. Reading store" (`223:9257`, drawn 2026-11-13, not reviewed by the owner)
replaces parts of section 10 for the read-only plan. Built: the two lists and rail, the
pipeline view, the section's rows, the Agent answer (`223:11488`: a statement, then
each reference as an Attachment that opens what it names) and "Ask the Agent about
this" (`223:11018`, `223:11259`). Where the code differs: a proposed pipeline's row shows its best
score and the range on hover; "Unknown name" rows show no code (it is in the title); the
claims of a pipeline show only when one pipeline is selected, above its sections; a
section in no pipeline has no Owner row. Two
lists with a rail item each: Pipelines `223:9298` and Sections `223:9612` (rails
`223:9258`, `223:9572`), in place of the mixed list `209:7134`. The pipeline view with
name, owner and operator as dated claims on the pipeline `223:9866`, in place of
`209:7358`. A section's rows with a Pipeline row in three states and Owner reading "On
the pipeline": `223:10098`, `223:10416`, `223:10717`. Proposals whose link reads "Ask
the Agent about this": `223:11018`, `223:11259`. The Agent answering from store, each
statement followed by a reference drawn with Attachment: `223:11488`.

The ends and cuts store proposes are built (see the differences above). Pipelines made
from sections and proposed pipelines are designed and not built: Studio page section "10. Pipelines: making one, and deciding
on proposed ones" (`209:7133`), drawn 2026-11-13, not yet reviewed by the owner. The list
in three groups `209:7134`; the pipeline view `209:7358`; a proposed pipeline `209:7685`;
the section menu `209:7993`; moving a section `209:8268`; Last seen proposed `211:8081`;
a cut proposed `211:8327`; Last seen cited to two maps `213:8036`; screens `213:8451`,
`213:8956`, `213:9371`. New for it: Badge variant `proposed` (purple, always the word
"Proposed"), `ClaimSummaryRow` (`208:5465`), and properties `Show name` and `Show Unknown
name` on PipelineRow, `Show proposed` on TreeItem, `Show quote` on Citation.
Making a pipeline is a right-click menu item or a request to the Agent, never a button in
the right panel. Proposals are decided in the Agent's inbox, on the chat's card (the ProposalCard frames
`216:9591` and `216:9658` are not built; the inbox is switched off); the right panel shows
what is proposed and a ProposalLink to the Agent.

In code ahead of Figma, as stock shadcn parts with stories but no Figma component yet
(phase 4 of plan 2026-12-06-005): Tooltip, Popover, Hover Card, Dropdown Menu, Context
Menu, Combobox, Calendar, Textarea, Toast (Sonner), Skeleton. Do not invent these in
code; ask or design in Figma first: the full-width table, Tabs, Table.

Section "28. The Agent chat" (`532:23947`) and section "29. Searching with cite"
(`543:24042`) are built (2026-11-23, plan `2026-11-23-001`): the card on boards A and B
is `components/decision-card.tsx` (frames in Figma, not a library component); a change
card, a search card and a finding card are built on it in `screens/studio/panels/`; the
fixed lines of board C are `agent-notice.tsx`; the empty chat's examples (board E) are in
`components/composer.tsx`. Not built from them: the answer grouped into Saved, Worked
out and Leads with sources numbered once (board C 4), the 720 wide chat (board D), a
set found by a rule, the running minutes on a search card, and the inbox's proposals on
the card. The grey block's colours are under AA on `muted` (a token question).

Section "30. A section shows every fact it has" (`563:24267`, drawn with the owner and
built 2026-11-29, studio#21, plan `2026-11-29-001`). Boards A to F: a section's own
owner, with the warning icon when it is not its pipeline's (`563:24271`); Build date read
from the status (`563:24676`); several claims on one fact, the latest shown and the icon
on a contradiction (`563:25007`); links to other sections (`563:25450`); a proposal with
every citation (`563:25827`); the hover card with the row's value (`563:26161`); the rules
card (`563:26185`). Then the fact window in five states (`573:24980` one accepted claim,
`573:25066` two that disagree, `573:25195` Unknown with a proposal, `574:25082` differs
from the pipeline, `574:25177` Build date from status). In code: `AttributeRow`'s
`notice` and `components/warning-mark.tsx` (the icon, in the text colour, with a stock
Tooltip), `components/claim-card.tsx` (`ClaimCard`, frames in Figma, not a library
component), `components/section-link-row.tsx` and the window in
`screens/studio/citation-dialog/`. Where the code differs: the notice is one sentence
built from the two values ("Sources disagree: Yew Fuel Co. and Alder Gas Co. hold for the
same years."; for a fact fixed for a section's life, diameter, "Sources disagree: 8 in and
10 in. A section has one size for its whole life.", drawn in `573:25066`);
an own owner's card reads "Applies to: This section only", a pipeline's "From the
pipeline <name>" as a link; the Build date group reads "Status · n accepted". Not drawn,
built: "Replaced 12 in" on a card after a person's correction, and "1 claim has no
source".

Section "31. Switching network" (`587:24984`, a first sketch drawn 2026-11-29, not
reviewed by the owner; built the same day, plan `2026-11-29-002`). A rules card
(`587:24986`), the top bar with the network select closed and open, the right panel on
natural gas beside electricity (Line, Voltage), the hover card, and the screen on each
network. In code: `NetworkSelect` in `screens/studio/top-bar.tsx` (stock shadcn Dropdown
Menu with a radio group on a `TopbarButton`, as Help is; not a library component in
Figma), the words in `src/data/network-words.ts`, the sample's second file
`public/fixtures/sample-electric.json`. Where the code differs from the sketch: the
list header reads "Not in a line" (today's sentence with the word put in; the sketch has
"In no line"); the menu's tick is the menu's own check mark; on the sketch the map of
the electricity screen is not redrawn, in the app it is another place; the select sits
between the app's name and the trail ("Lineage Studio, Electricity, Northgate, Halden
to Marlow"). Not drawn: the select disabled, one network only, the Voltage filter, the
menus and windows in electricity's words.

## Fields and toast: where the code differs (2026-12-26)

In the redesign file, Input, Select, Textarea, DateField (`21:2458`), AttributeRow
(`8:459`) and Toast (`21:2368`) are not redrawn yet. In code the toast is a light card,
not dark; Details' fields are 28 high, not 24; pointing at a field shows an edge; the
filter's number box is filled like every other field; DateField leads with a calendar
icon, which is not on the Icons page. The rules are in `docs/design-system.md`, "Fields"
and "Toasts".
