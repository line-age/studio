# AGENTS.md: the Studio screen

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.
The map's rules are in `map/AGENTS.md`, Help's in `help/AGENTS.md`, and the Agent's chat
(`panels/agent-*`, `widgets/`, `src/data/agent/`) in `docs/agent-chat.md`: read that one before
touching the chat.
Paths are written as in `frontend/AGENTS.md`: `src/...` is from `frontend/`; a bare
`panels/`, `map/`, `table/` or `widgets/` is under `src/screens/studio/`.

## What the redesign overturns

> **Redesign in progress on this branch** (line-age/studio#86). The issue and the
> redesign Figma file `JKCKbCn6zXgauIJMBfSC4I` win over this file wherever they
> disagree. Four regions with one job each: the Agent, a left list of sets, the map
> with a table drawer, and a right panel with Details and History for the thing
> clicked last. Rules below that the redesign overturns, until the sections are
> rewritten and this note is removed:
>
> - "Every change opens a modal": changes happen in place (a table cell, a Details
>   row) or, across several sections, in a waiting row in the Agent. No modals.
> - The scope switch (All, Pipelines, Unplaced): the left list chooses the set.
> - The Agent's action cards: the Agent speaks in done lines, waiting rows and one
>   working line.
> - The fact window: a fact's claims and sources show in Details and History.
> - "Not designed means not built" is read against the redesign file, not the first
>   Figma file.
> - Studio opens with the left list alone; the Agent, the table and the right panel
>   start closed (the owner, 2026-12-20; the Agent was open until then), and the right
>   panel opens on the first click (the owner, 2026-12-13).
> - The right-click menu on a section is gone, on the map and in the menus below
>   (the owner, 2026-12-13): which pipeline a section is in is changed in Details'
>   Pipeline row, and changes to several sections in Details' set view. The map has no
>   right-click menu; the SelectionBar has no Change menu and no Clear button. It shows for one
>   selected section as for several ("1 selected"; the owner, 2026-12-14). It is one
>   pill (the owner, 2026-12-14, after Figma's file-title pill), kept simple so it reads
>   the same for any network: the selection's menu (the select icon and a chevron: Show
>   on map; "Show n hidden" and Select only what shows while some are on a hidden line;
>   Clear selection), "n selected" with no noun, a thin rule, and a blue "Ask" with the
>   sparkle; nothing else (Esc puts the bar away; a click on empty map clears). The
>   chat's rule is not on the bar: it is the count's tooltip and is read out with it.
>   It is centred in the space between the map's left inset and the column of tiles
>   (12 from the left; 12, a 30 tile and 12 from the right), never under a tile. It is
>   one of the map's controls: the ToolBar's surface, padding and gap (the same
>   height), its menu the ToolBar's tool and chevron, Ask 30 high; a menu closed with
>   the mouse leaves no ring. `pipeline-actions.ts`
>   is gone.
> - History is what is known (the owner, 2026-12-18; plan `2026-12-18-001`, Figma
>   `224:1508`): accepted claims and confirmed links only, never a proposed or rejected
>   one. A claim a tool found and a person accepted is one line on the day of the accept,
>   at its time when store keeps one ("Reviewer One accepted Owner on ..."), with "Found
>   by the Agent, 3 Dec 2026" under it (`data/history.ts`). The Agent's "Who changed one fact"
>   follows the same rule.
>   `foundWords` says cite as "the Agent": nothing a person reads names cite or store.
> - The trail names what Details reads (`details/reading.ts`, shared by both): a section
>   under its pipeline, or under Unplaced; a selection as Details says where it is. The network's name goes back to All sections.
> - The table and Details show every attribute the network on screen has (the owner,
>   2026-12-24). Both read the list from the rules file (`sectionAttributes`,
>   `lineAttributes`, `statedFacts` and `lineFacts` in `src/data/fact-catalogue.ts`; what
>   is read from store and what a person can type use it too), so an attribute
>   added there shows in both with no screen change; never list attributes in a screen. An
>   enum with no allowed words yet (commodity) shows once it has some. Status, Build date
>   and Geometry show and do not edit (`notTypedWords`). Not in Figma yet.
> - Several sections together (a pipeline's, a set's, a selection's) say each attribute as
>   one line: the most common value, "+4" for the others and "11 Unknown"; a press lists
>   every value with its count (`details/shared-row.tsx`, `details/value-list.tsx`; in a selection a fact that edits
>   keeps its box, and "3 values" at its end lists them; the owner, 2026-12-26; Figma
>   `429:5360`). First seen of a set is its range of years. How many they are and how long
>   stand in the heading. There is no "Unknown" group and no "Mixed".
> - Rows in Details are 24 high, 28 apart, as in the left list (Figma `429:5176`).
> - An Unknown value with nothing proposed shows the sparkle at rest; on other closed rows it
>   takes the end word's place while the row is pointed at, and "Hide" stays
>   while an open row is pointed at.
> - Details and History head the thing with its kind's icon on a tinted tile, its name, and
>   one quiet line: the kind, then a code ("Section · S-0143"), a selection's place or a set's
>   count (the owner, 2026-12-26; Figma `384:3378`; `details/reading-head.tsx`, one for both
>   tabs). A pipeline's count and length head its sections' group ("All 7 sections", "199 mi").
> - A fact opened in Details shows every claim, each with its sources as quote cards: the
>   source's words, then the source and where in it (the owner, 2026-12-26; Figma `387:3378`;
>   `details/quote-card.tsx`). Nothing folds inside it; past two sources, "Show n more sources".
>   A lone claim does not repeat the value its row says. "Not on" always shows.
> - Details is ruled groups that fold (the owner, 2026-12-26; Figma `371:3310`): Attributes,
>   then Worked out for a section, Style and All n sections for a pipeline; a folded one can say a figure. Every value is a box: darker, a press edits it
>   in its row, with Save and Cancel under it; lighter, it is read from somewhere else and a
>   press opens its claims and nothing explains why it does not edit (a section's Name, Owner and Operator alone link to its pipeline). On a darker box the source word opens
>   the claims. What edits is what store takes (`writableOnStore`), on the sample too.
> - Style holds a pipeline's colour (seven offered, `PALETTE`, or any other from the +, which
>   warns when it is close to a colour that means something, `map/reserved-colours.ts`), Show
>   line and Show name. The chat's six colours by a fact are its own (`chat-colours.ts`).
> - The Agent's icon is the twin sparkle (`components/agent-icon.tsx`), twinkling while it
>   works; the app mark is the app's alone (top bar, signing in, the browser tab).
> - A section no source names goes by its code everywhere, Details included ("Unknown
>   name" under it). In no pipeline is said as "In no pipeline", in the cell, the
>   footer, the group and the filter, never as Unknown.
> - The table brings the section clicked last into view, unfolding its group. Below 512
>   the table bar's Filter and Group are icons; below 448 its title goes too, and its count
>   gives way to an open search. On a map narrower than 768 the scale bar stands above
>   Mapbox's logo, and below 576 the toolbar stands above the credits. Not in Figma yet.
> - A proposed claim is decided in Details: opened, it shows its source and who found
>   it, then Accept and Reject (`details/proposal-decide.tsx`, through `decide-claim` and
>   `panels/use-decision.ts`). Accept adds it beside the other values, never in their
>   place; the warning mark says when two cannot both hold. No Undo. A typed value is
>   accepted at once, as before.
> - What goes with a question (plan `2026-12-14-003`, C12; Figma `122:291`): what is
>   attached, or, while nothing is (the owner, 2026-12-26), where the map is as a pill
>   ("Around Tulsa" up to 160 km across, the state's name further out, `use-map-view.ts`,
>   Mapbox reverse geocoding; "This part of the map" without a token), sent as the
>   view's `map_view`, beside the question so an older Agent answers as before, unless
>   taken off; it comes back for the next question. While a
>   section is attached, or sections are being picked, the "Context for this chat" card
>   stands above the message box (`panels/agent-context-card.tsx`): each thing with its
>   ×, Pick on the map and Clear. Picking (`agentPicking`): a click on a section puts it
>   on the question or takes it off and selects nothing; the pick bar stands where the
>   selection bar does (`map/pick-for-agent-bar.tsx`); Done or Esc ends it. No editions
>   (the owner, 2026-12-18).
> - "Waiting for review" (the filter once called Proposals waiting, `needsDecisionOnly`)
>   keeps sections with a claim of their own waiting (`claimWaiting`); a proposed link
>   alone does not pass. While it is on the table is one row per claim waiting
>   (`table/waiting-table.tsx`, chosen by `table/studio-table.tsx`): Section, Fact, Now,
>   Proposed, Source, Found by, oldest first; a click opens Details at that fact; nothing
>   is decided in the table. There is no "Waiting for review" set in the left list.
> - A click on a section opens Details in the right panel (the owner, 2026-12-13); the
>   SectionCard is not used for now.
> - The map's controls share one size system (`map/map-control.ts`): 30 square buttons,
>   18 icons, radius 8, a border and the map control shadow, 6 apart; 12 from the sides.
>   The credits run along the foot (Mapbox logo, scale, attribution); the ToolBar sits 12
>   above the foot, with Select, Lasso and Comment only (no Undo, Redo or Bookmark while
>   nothing stands behind them). A map control pressed with the mouse gives its focus
>   back, so a key after it draws no ring; the focus ring everywhere is 2 px, keyboard only.
> - The column of tiles at the map's top right (the owner, 2026-12-13): Search a place (a
>   box to its left; Mapbox Geocoding v6 forward, five places near the map's centre; a
>   pick moves the map quietly), Measure (clicks add points, the distance runs in the
>   person's unit, a
>   double click or Enter ends it, Esc cancels, a second press drops it; its readout
>   stands to its left) and the Map key last (how lines are drawn, no pipeline colours;
>   open, it stands under the tile; this browser remembers it open, `studio.map-key-open`).
>   What a tile opens never moves the column.
> - The map bar shows "Filter · n" while filters are on, and it opens the table with its
>   filter open (`filtersOpen` in the store); the left list's choice is not repeated there
>   as a chip. The filter has no "Any of these" for a person; a group the Agent sends
>   (`any_group`) still shows. A number with units filters in the attribute's base unit.
> - Every way to hand something to the Agent reads "Ask", with the sparkle.
> - A pipeline's colour is a circle (in its line colour when none is set), and its colour,
>   label and hidden state are kept in this browser per network (`studio.map-style`,
>   `studio.map-hidden`).

## The screen as built

- The right panel's heading for a pipeline no source names reads "Unknown name"
  (the orange word) with its code beside it, as its row in the list does; never the
  code in the name's place.
- One list, one rail item ("Network"), with a three-way switch above it: All, Pipelines,
  Unplaced (`panels/scope-switch.tsx`, a shadcn ToggleGroup: three buttons, one pressed, drawn as
  Figma has it, a grey track with the chosen one on a white pill; Figma section 18,
  `403:14721`;
  the owner, 2026-11-21; plan `2026-11-21-001-feat-studio-scope-switch-and-filters`).
  One is always on and Studio opens on All. The switch (`scope` in the store, `sc` in
  the URL, `Scope` and `inScope` in `derive.ts`) sets three things in one move: the rows
  of the list, the lines on the map and the filters offered. A section is placed once a
  person confirmed it part of a pipeline (`isPlaced`); one only proposed for a pipeline
  is unplaced. Pipelines: "Pipelines", then "Proposed pipelines" (no section confirmed,
  only proposed; the row shows the best score bare, all scores on hover). Unplaced: one
  row per edition with the sections in no pipeline that it is the first to show. All:
  the pipelines, the proposed ones, then "Not in a pipeline" with those edition rows.
  With no pipelines in the data the Pipelines list says what a pipeline is and how one
  gets made; it is never blank and never a stand-in row. There is no Group by: sections
  in a pipeline are not listed by edition. Rows are groups only, sections are on the
  right. The title and the column head come from `SCOPE`; the header counts sections,
  never rows ("2 pipelines · 42 sections" on Pipelines), and holds no counts by status.
  `summarise(network, rule, scope)` builds the rows; `editionRows` builds edition rows
  of any set of sections. In `studio-data.tsx`, `scoped` is the sections the switch
  shows, once each (on Pipelines that is every section a row holds, so a proposed
  pipeline's sections are drawn and counted there too, thin), and the counts, the filters, the search and the map read it;
  `everySection` is the whole network whatever the switch says, and only the selection
  reads it. Switching never changes the selection: a section the switch hides stays
  selected and counted in the right panel, under its pipeline or its edition
  (`useSelectionGroups`), and is drawn again when the switch goes back. A row's `kind`
  is `pipeline`, `proposed` or `first-seen`: do not write "pipeline" into a string that
  covers them all. A group handed to the Agent goes as its section ids, never "all":
  its row is not in every list. Only a pipeline row sets `selectedPipelineId` and `p`.
  Something that leads to a pipeline (a link with `p`, "From the pipeline", a reference
  in an answer) calls `showPipelines`, which moves the switch off Unplaced. Something
  that opens one section from outside the list and the map (a reference in an answer,
  a link with `sel`) calls `useRevealSection`, which moves the switch to All when it
  hides that section.
- A group's row follows the filters and, while the list follows the map, the view
  (`narrowRows`, the owner, 2026-11-13): it counts and selects only the sections that
  pass, so "1929 edition" with the State filter is that edition in that state. A
  pipeline's row stays the whole pipeline; its sections that do not pass are dimmed on
  the right. The selection's groups follow the filters but not the view, so a pan
  never changes what is selected.
- The table draws only the rows in view, 12 either side (`table/table-body.tsx`,
  `@tanstack/react-virtual`); empty rows stand in for the rest. What it lists is
  `table/table-items.ts`, a flat list of group heads, sections and Show more. Counts,
  the footer, filter, search, sort and group work over every section; a row with focus
  stays drawn. Tests see rows because `src/test/setup.ts` gives the scroller
  (`data-slot="table-scroller"`) a height. The browser's own Find does not reach a row
  that is not drawn; the table's Search does. Time it with `pnpm measure:table` on a
  production build, `GPU=1`: headless Chromium without the card draws the map in
  software and its cost lands on every action.
- The table has one Status column: the
  split by status as a bar, then the word for the whole (a status never shows as colour
  alone). On Unplaced it has no Code and no
  progress column: an edition has neither. On All, where pipelines and editions are
  listed together, an edition's row leaves those two cells empty.
- A pipeline's own claims are name, owner and operator. The right panel shows them
  above its sections when one pipeline is selected (`pipelineClaims`; the value,
  then its period muted apart, "Alder Gas Co." "by 1931", never one string that reads
  as the name; an owner that changed is two rows; a contradicting pair is
  marked). A section has a Pipeline row: the pipeline's name, "Not yet <code>'s" with
  the proposal, or Unknown; its detail says which, and who proposed it. Then its Owner
  and Operator rows (Name only when the section holds a name claim): its own, or its
  pipeline's, whose fact window links to the pipeline as a whole (`useOpenPipeline`,
  `p` in the URL). The Company filter reads the pipeline's owners
  (`ownersBySection`) and a section's own; search finds a value read from the
  pipeline as the pipeline's.
- The view is in the URL (`url-state.ts`): the switch, status, filters, search, list
  follows map, map position, one section. Not layout or the map key's eyes.
  What an older link carried and the screen no longer has is read past, never an
  error: the grouping (`l`), the Pipeline filter (`pm`), the First seen range (`f`) and
  the edition in force (`e`). Such a link opens on All. Add a field there when adding
  a filter. No test or screenshot uses a real name in a URL; a person is named in a
  URL by store's id, never by name.
- Filters are the second level of the list panel (the owner, 2026-11-13): the button
  beside the search opens every filter on one screen in place of the list, at the
  list's own width (a table folds while they are open and comes back on Back), with
  Back, Clear all and a live "Show n sections". Status is one of the filters and always
  shows. Any other group shows only while it is on, or while it can narrow what the
  switch shows: one of its choices would leave some sections and not all of them
  (`canNarrow`, `passingWithout`, `rangeNarrows`; the owner, 2026-11-21). So on data
  with no diameters, owners or build dates those filters are left out, and come back
  by themselves once claims exist. "Proposals waiting" and "Changed since review"
  follow the same rule inside Status. The filters about a section on its own are
  First shown by (a search with a dropdown of editions, several tickable, each with
  its count; `fe`), State (`st`), Length (from and to, kept in km and said in the
  person's unit, measured along the route as traced, `lengthKm`; `len`) and Proposed end (the whole section, or part of it:
  `proposedEnds[].kind`; `pe`). They are offered on All and on Unplaced. On Pipelines
  they are not offered and not in force, their chips are not shown, and their values
  are kept and in force again when the switch goes back (`sectionFiltersPaused`).
  There is no Pipeline filter: the switch does that. Every filter is one entry in
  `screens/studio/filters.ts` (when it is on, what turns it off, its chip, what it
  asks of a section, whether it pauses on Pipelines); the store's "filters on" and
  "clear all", the chips and the criteria read it. Adding a filter: its fields and
  setter in the store, its words in `url-state.ts`, its key in `FILTER_KEYS` and an
  entry in `filters.ts` (tests fail until both, and a test row, exist), its
  control in `panels/filters-panel.tsx` (controls in `filter-controls.tsx`, options
  and "which groups show" in `filter-options.ts`), and a row in `FILTERS` in
  `filters-behaviour.test.tsx`. Traced by is a fifth of them
  (a search with a dropdown of tracers; `tb`, store's id of the person, never the
  name): store's list names who asserted each section's route (`traced_by`, a person
  only), kept as `section.tracedBy`. A tracer's name is shown on the screen and goes
  nowhere else.
  Every filter reads `section.values` and what the list gives; none reads a section's
  detail. The list itself shows only the filters that are on, as chips; counts by status are in
  Filters only. The filter button shows how many are on. The map key and "List follows
  the map" are map controls, not filters. There is no Filters or Editions panel in the
  rail.
- Not designed means not built: nothing new until Figma has it. Section 7 of the Studio
  page has the status counts, in-place filters, layers button, Settings and the table.
  The one menu is the right click (stock shadcn Context Menu, the owner's request).
  A row's ⋮ (`MoreButton`, shown on hover and focus, always on touch) opens the same
  menu, so it can be found by looking (plan 008, A4).
  Every change opens a modal (Figma section 20, `469:17256`; the owner, 2026-11-22):
  nothing changes in a panel, a dock or the list itself. Menu items carry no dots. The
  menus are the same in the list and on the map: a pipeline row
  offers Edit pipeline and Sections, never Make pipeline (`472:17456`); one section in a
  pipeline Edit, Move to a pipeline and "Remove from <pipeline>" (`472:17474`); one in
  none Edit, Add to a pipeline and Make pipeline; several "N sections selected", Edit
  selected (N), Make pipeline and Add to a pipeline (`472:17496`). On the map no row was
  clicked, so one section is Edit and several are Edit selected (N) alone. The modals are
  mounted once (`panels/editing-modals.tsx`) and opened through the store (`edit`,
  `editing`), each built on `components/edit-modal.tsx` (header with the verb and the
  thing; fields one per row, the label at 96; a footer that says what Save will do, Cancel
  and the action with its count; "Saving"; not saved, the modal stays open with the reason
  above the footer and the action reads Try again, sending the same change with the same
  key): Move / Add to a pipeline (`editing/move-modal.tsx`, `471:17342`: find a pipeline,
  nothing chosen until a click, Not in a pipeline; Remove opens it set on Not in a
  pipeline; no New pipeline), Make pipeline (`make-pipeline-modal.tsx`, `471:17383`: an
  optional name, one bundle), Edit pipeline (`edit-pipeline-modal.tsx`, `471:17263`: Name,
  Owner, Operator and a note, by the rules file; an edit adds a claim beside the old one
  until store can reject the old one in the same bundle) and Sections
  (`sections-modal.tsx`, `472:17366`: find by code or name, Remove with Undo, Save changes
  in one bundle). Pick on the map folds Sections into a bar (`map/pick-bar.tsx`,
  `475:17477`): the draft is in the store (`SectionsDraft`), the map shows the whole
  network whatever the switch says, a click on a section adds it (blue) or marks one of
  the pipeline's own for removal (faint red, `map-removed`; never dashed; B13), a label beside the pointer says
  what a click does (`map/map-pick-label.tsx`, `482:19090`), Done goes back to the modal
  and Cancel or Esc drops only the picks. On a section row,
  above the changes, "Edit" opens the Edit sections window on that row alone; where the row is
  ticked as part of a bigger selection, a muted "N sections selected" line and "Edit
  selected (N)" open it on the whole ticked selection instead, never silently on more
  than the menu says (`add-to-agent.tsx`'s `EditTarget`). Every menu hands its thing to the Agent with one item, "Ask" (the owner, 2026-11-22): no
  starter questions, no "Add to the Agent chat". A claim row offers Edit (the section's Edit
  window; on a pipeline's own claim, Edit pipeline) and Ask; a section's Pipeline row its
  pipeline changes and Ask; a source Ask. "Ask the Agent about this" under a proposal (Figma
  `223:11018`) still puts its question in the box and decides nothing. Choosing an item leaves the
  cursor in the chat (`finalFocus`). Tooltips are on the filter icon, the filter chips
  and the "List follows the map" button (stock shadcn Tooltip).
- Edit and Edit selected open the Edit sections window (`panels/edit-sections-dialog.tsx`;
  needs a Figma design). One section's own fields prefill as they read now; several
  sections show a field as Mixed (placeholder, not a value) where they disagree, and
  typing into it sets the same value on every section still in the edit. A section can
  be left out of a bulk edit (a crossed-out chip) and added back. A field changed from
  what it opened with gets a small dot and a Reset that puts the old value back, and the
  footer lists what will change ("Will update Diameter on Alder to Birch" / "Will update
  Diameter on 3 sections"). Saving shows an Undo toast. A date field
  (`panels/date-field.tsx`: day, month or year, with "Originally: …" under it once the
  value is changed from the text the claim opened with, never while it still holds it, and the Last-before-First
  error under Last seen) is disabled with a short note on real store, since store cannot
  yet take a date write from Studio — the simpler of the two options the owner allowed,
  over blocking Save. Build date is the exception: a year typed is saved as status
  "operational" from that year, on store and on the sample (R8). Status is
  left out of this window for now. What can be typed, and how text becomes a value, is Studio's one rules file
  (`src/data/edit-rules.ts`, zod schemas from `src/data/attribute-rules.json`: store's
  registry plus a quantity's units and lower bound, which store does not enforce yet; the
  same file the Agent checks its proposals against): a field that breaks it shows the
  rule under it ("Give the unit: in or mm.") and Save waits. Never a check of a typed value
  anywhere else. Saving a person's edit on the fixture, or on store
  for a field store does take (a diameter today), writes it as an accepted claim
  at once: a person's edit needs no citation to be believed. An edit of one section's
  fact with exactly one accepted value of its own replaces it: store's correction,
  the old claim kept and tied to the new one, so its fact window says "Replaced";
  no Undo, and the toast says the earlier value is kept (R28, `claimToReplace` in
  `panels/section-edits.ts`). Several sections, two values, Build date or a value
  read from the pipeline add, with Undo. An agent's claim is never
  changed this way; it stays a candidate until a review accepts or rejects it, same as
  before.
- In the list, Ctrl or Cmd and a click on a row adds it to the selection or takes it off
  and leaves the map where it is, as the box and Space do. A plain click still selects
  just that row and fits the map.
- A row chosen in the right panel opens the fact window (`citation-dialog/`, Figma
  section 30 over section 21's sources window; studio#21): there is no detail docked
  at the bottom of the panel. Its title is the fact and the section; under it the
  notice when the row is marked; then every claim of that fact as a card
  (`ClaimCard`: the value, its period, who found it and who accepted it or who set
  it, what it replaced, then its sources, one `SourceCard` each), "Accepted · n"
  first, then "Proposed · n" with every citation of a proposal, a proposed end told
  and "Ask the Agent about this". An accepted claim with no source is counted ("1
  claim has no source"). Build date says it is read from the status and its cards are
  those status claims. A value typed in Studio ("Studio edit") reads "Entered by
  hand", never a source. Then "Other facts of this section" (the owner's words for
  this window, 2026-11-29), one line each with how many sources; a click swaps the
  window to that one. Edit (the section's Edit window, only for a fact it can change),
  Show on map and Done close it, back to the row. A claim that
  is Unknown with nothing proposed opens it too: "No source yet." and "Ask the Agent
  about this" (the question "What could we look for here?"); every row that reacts
  to the pointer opens something. The Pipeline
  row opens the same pop-up with which pipeline and why. A source's number in an
  Agent's answer opens it too.
- The counts in Filters are what the switch shows after the other filters; they never
  follow the map.
  Only the list follows it (`listFollowsMap`), and only once the person turns it on: Studio
  opens with the whole network listed (the owner, 2026-11-23; `v=1` in the URL, an older
  link's `v=0` reads as the default). While on, its header says "n of m in view".
  While the list is a table (`tableOpen`) it holds everything and the follow button
  shows as paused.
- Reading is not selecting. A click on a section in the right panel opens it (or
  closes the one being read) and the map draws it heavier (`sections-reading`); only
  the boxes, the list and the map change the selection.
- The left list is a tree, as the right panel is (`role="tree"`, rows `treeitem`),
  and a list only: no row opens (B6, the owner 2026-12-12). It has one row per
  pipeline or first-seen group; a row's sections and a pipeline's own claims are in
  the right panel only, so nothing is shown twice. Search is the exception; it lists the sections it found under each hit.
- Progress is said one way, with its noun, from `derive.ts`: a pipeline "4/6 done", a
  section "2/3 cited" (required claims, by the network's rule), a group in no
  pipeline "2 sections". No Unknown count on a section row; Unknown is a word on a
  claim.
