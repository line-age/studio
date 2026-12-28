# AGENTS.md: the Studio screen

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.
The map's rules are in `map/AGENTS.md`, Help's in `help/AGENTS.md`, and the Agent's chat
(`panels/agent-*`, `widgets/`, `src/data/agent/`) in `docs/agent-chat.md`: read that one before
touching the chat.
Paths: `src/...` and `docs/...` are from `frontend/`; any other path (`panels/`, `map/`,
`table/`, `details/`, `widgets/`, `filters.ts`) is from this directory.

This file says how the screen is now. When a rule changes, change its line here in the
same pull request; do not add a second line that overrules it.

## The screen

- Four regions with one job each: the Agent, a left list that chooses a set, the map with
  a table drawer under it, and a right panel with Details and History for the thing
  clicked last. The design file is `JKCKbCn6zXgauIJMBfSC4I`, and
  the node ids below are in it. What is built here is the reference for how it looks.
- Studio opens with the left list alone; the Agent, the table and the right panel start
  closed (the owner, 2026-12-20). A click on a section or a pipeline, several lines
  picked on the map and the first tick in the table open the right panel, which then
  follows the ticks and stays shut once closed; the chat changes the selection and leaves
  the panel as it is (the owner, 2026-12-28; `opened` on `Clicked`,
  `table/tick-sections.ts`).
- Changes happen in place (a table cell, a Details row) or, across several sections, in a
  waiting row in the Agent. A change has no modal, with one exception (the owner,
  2026-12-28): a new pipeline made of several sections asks for its facts first
  (`details/new-pipeline.tsx`), those the rules file lets a pipeline hold, each of which
  may stay Unknown. A small modal also confirms deleting something that can't be undone,
  as a chat (the owner, 2026-12-27). There is no right-click menu on the map or on a
  section (the owner, 2026-12-13).
- Handing a thing to the Agent reads "Ask", with the sparkle; on a fact's row in Details
  the sparkle is "Find a source" (`details/find-source.ts`). The Agent's
  icon is the twin sparkle (`src/components/agent-icon.tsx`), twinkling while it works; the
  app mark is the app's alone (top bar, signing in, the browser tab).
- A section no source names goes by its code everywhere, with "Unknown name" under it in
  Details. A pipeline no source names reads "Unknown name", the orange word, with its
  code beside it, in Details' heading and in the left list; the table, its groups and
  filters, and a list to move to give its code (`pipelineLabel`).
- In no pipeline is said as "In no pipeline", in the cell, the footer, the group and the
  filter, never as Unknown. A section is placed once a person confirmed it part of a
  pipeline (`isPlaced`); one only proposed for a pipeline is unplaced.

## The left list

- It chooses a set (`panels/network-list.tsx`): All sections, Unplaced, then one row per
  pipeline under a heading that folds. A click sets what the table lists and the map
  draws in full, the rest faint (`chosen` in the store, `c` in the link), and opens the
  right panel on that set's Details; it never changes the selection. No
  row opens (the owner, 2026-12-12); there is no "Waiting for review" set.
- Its search finds pipelines by name or code. A row's actions show on pointing and on
  focus: Zoom to, Hide on map, and a menu of Zoom to, History and Ask, which a right click
  on the row opens too.
- `scope` in the store (all, pipelines, unplaced) has no control in the list. The Agent
  sets it, and the table's filter shows it as a line that can be taken off. On
  `pipelines` the filters about a section on its own (`aboutSection` in `filters.ts`) are
  kept, ask nothing and show no chip.
- What draws again on a click: `StudioScreen` holds no state a click changes. A part that
  only opens a region reads `useRegionActions`, not `useRegions`; one that needs only the
  network reads `useNetworkData`, not `useStudioData`, which changes with the list's choice.
  A table row is drawn again only when it changes (`table/table-redraws.test.tsx` counts).
- In `studio-data.tsx`, `scoped` is what the list's choice and the scope leave, for the
  table and the filters; `shows` says it of one section, for the map; `everySection` is
  the whole network.
- A section the choice or the filters hide stays selected and counted
  (`useSelectionGroups`). Something that opens a section from elsewhere (a reference in
  an answer) calls `useRevealSection`, which sets `scope` back to all and leaves the
  filters: a section they hide opens with no line on the map; something
  that leads to a pipeline calls `showPipelines`.
- A pipeline's colour is a circle (in its line colour when none is set). Its colour, label
  and hidden state are kept in this browser per network (`studio.map-style`,
  `studio.map-hidden`).

## The selection

- The SelectionBar shows for one selected section as for several ("1 selected"; the owner,
  2026-12-14). It is one pill with no noun, so it reads the same for any network: the
  selection's menu (the select icon and a chevron: Show on map; "Show n hidden" and Select
  only what shows while some are on a hidden line; Clear selection), "n selected", a thin
  rule, and a blue "Ask" with the sparkle; nothing else. Clear selection is in the menu
  and is not a button on the bar (the owner, 2026-12-13).
- The rule the chat selected by is not on the bar: it is the count's tooltip and is read
  out with it.
- The bar is centred between the map's left inset and the column of tiles (12 from the
  left; 12, a 30 tile and 12 from the right), never under a tile. It has the ToolBar's
  surface, padding, gap and height, its menu the ToolBar's tool and chevron, Ask 30 high.

- While a section's geometry is edited (`geometryEditOf`), nothing takes the person off that
  section. A store action that would is refused and returns false (`leavesTheEdit`); a
  caller that goes on to something else (a fit, a panel, a line in the chat) goes on only
  when the action returned true.

## Details and History

- Details follows `clicked` in the store, not `selection`. `select` and `selectSection`
  set both; `toggleSelected`, `selectPipeline`, `addToSelection` and `focusSection` do
  not set it. A new way to select says which it means.
- The trail names what Details reads (`details/reading.ts`, shared by both): a section
  under its pipeline, or under Unplaced; a selection by where it is
  (Unplaced when none is in one). The network's name goes back to All sections.
- Both tabs head the thing with its kind's icon on a tinted tile, its name, and one quiet
  line: a section's kind and code ("Section · S-0143"), a pipeline's kind (its code only
  while it has no name), a selection's place and length, or a set's counts and length
  (the owner, 2026-12-26; `details/reading-head.tsx`). A pipeline's count and
  length head its sections' group ("All 7 sections", "199 mi").
- Details is ruled groups that fold (the owner, 2026-12-26): Attributes,
  then Links (when it has any) for a section, Style and All n sections for a pipeline; a folded one
  can say a figure. Rows are 24 high, 28 apart; the left list's rows are 28 high.
- A section's or a pipeline's value is a box. A darker one edits in its row on a press,
  with Save and Cancel under it, and its source word opens the claims. A lighter one is
  read from somewhere else: a press opens its claims. A section's Name, Owner and Operator
  edit like any typed fact, on one section or several (the owner, 2026-12-28); one read
  from the pipeline says so with its claims, with a link to it. Traced by has no claims and opens nothing. Length and State are not in a section's Details (the owner, 2026-12-27, until it is settled where worked-out values come from); the table has them. A section's fact
  edits when store takes it (`writableOnStore`): in Details on the sample too, in the
  table on store's data only. A pipeline's fact edits when its value is typed words or a
  quantity (`notTypedWords`).
- A fact opened in Details shows every claim, each with its sources as quote cards: the
  source's words, then the source and where in it (the owner, 2026-12-26;
  `details/quote-card.tsx`). Nothing folds inside it; past two sources, "Show n more
  sources". A lone claim does not repeat the value its row says. "Not on" always shows.
- An Unknown value with nothing proposed shows the sparkle at rest; on other closed rows
  it shows while the row is pointed at, in the end word's place where the row does not
  edit and beside the word where it does, and "Hide" stays while an open row is pointed
  at.
- A proposed claim is decided in Details: opened, it shows its source and who found it,
  then Accept and Reject (`details/proposal-decide.tsx`, through `decide-claim` and
  `panels/use-decision.ts`). Accept adds it beside the other values, never in their place;
  the warning mark says when two cannot both hold. No Undo.
- Several sections together (a pipeline's, a set's, a selection's) say each attribute as
  one line: the most common value, "+4" for the others and "11 Unknown"; a press lists
  the values with their counts, eight and then "Show n more values"
  (`details/shared-row.tsx`, `details/value-list.tsx`; the owner, 2026-12-26). In a selection a fact that edits keeps its box, and "3 values" at its end
  lists them. First seen of a set is its range of years. How many they are and how long
  stand in the heading. There is no "Unknown" group and no "Mixed".
- Which pipeline a section is in is changed in Details' Pipeline row, and several sections
  in Details' set view.
- A section with links has a Links group under Attributes (the owner, 2026-12-27; `details/section-links.tsx`), one row each: a link to another section,
  which goes to it; a line traced as gone, called by the map that first leaves it out
  ("Line gone by 1955"). Each says "confirmed" or "proposed". A proposed end opens to
  its two maps, who proposed it and its score, with Confirm and Reject
  (`details/end-decide.tsx`, `decide-end`); confirmed, it stays as a row and has no way
  back. A proposed cut opens with its reason and no buttons: store cannot cut where the
  proposal says.
- Style holds a pipeline's colour (seven offered, `PALETTE`, or any other from the +,
  which warns when it is close to a colour that means something,
  `map/reserved-colours.ts`), Show line and Show name. None of the seven is a state
  colour or the selection blue, and each is at least 3:1 on the map (the owner,
  2026-12-26; `map/pipeline-style.ts`). The chat's six colours by a fact
  are its own (`chat-colours.ts`).
- History is what is known (the owner, 2026-12-18; plan `2026-12-18-001`):
  accepted claims, confirmed links, when a section was traced and what was changed on
  this visit; never a proposed or rejected claim. On store's data a set or a selection
  has none yet, and says so. A claim a tool found and a person accepted is one line on
  the day of the accept, at its time when store keeps one ("Reviewer One accepted Owner
  on ..."), with "Found by the Agent, 3 Dec 2026" under it (`src/data/history.ts`). The
  Agent's "Who changed one fact" follows the same rule. `foundWords` says cite as "the
  Agent": nothing a person reads names cite or store.

## Editing

- What can be typed, and how text becomes a value, is one rules file
  (`src/data/edit-rules.ts`, from `src/data/attribute-rules.json`; the Agent checks its
  proposals against the same file). A value that breaks it shows the rule under the field
  and is not saved. Never check a typed value anywhere else.
- A typed value is an accepted claim at once: a person's edit needs no citation. It reads
  "Entered by hand", never as a source.
- An edit of one section's fact with exactly one accepted value of its own replaces it:
  store's correction, the old claim kept and tied to the new one, with no Undo
  (`claimToReplace` in `panels/section-edits.ts`). Several sections, two values, Build
  date, a fact that may hold several values or a value read from the pipeline add, with
  Undo.
- An agent's claim is never changed by an edit; it stays a candidate until a review
  accepts or rejects it.

- Several sections are edited in the right panel only; a table cell changes its own row
  (the owner, 2026-12-28). Over Save, one line for each value held now says
  what it becomes and on how many sections (`details/change-lines.tsx`); a section that
  says the value already is left out. The selected sections are listed under Attributes
  (`details/selected-sections.tsx`).

## The table

- The box in the head ticks every section the table lists. With sections selected the bar
  counts them and offers Clear; there is no Edit, the right panel is already on them.
- The table and Details show every attribute the network on screen has (the owner,
  2026-12-24). Both read the list from the rules file (`sectionAttributes`,
  `lineAttributes`, `statedFacts` and `lineFacts` in `src/data/fact-catalogue.ts`; what
  is read from store and what a person can type use it too), so an attribute added there
  shows in both with no screen change; never list attributes in a screen. An enum with
  no allowed words yet (commodity) shows once it has some. Status is picked from
  store's words with the year it holds from (`Since`; the owner, 2026-12-28), in its row
  in Details and in a popover under its cell; the year is asked for when there is a status
  already, since the one in force latest is what shows. It is added, never a replacement.
  Build date (in Details) and Geometry show and do not edit (`notTypedWords`). A section's
  name edits in Details and from the pencil in its cell; the name itself goes to the map. Build date has no
  claim of its own: where a year is typed for it, it is saved as status "operational"
  from that year (`src/data/store/write-edits.ts`).
- A column shows at first only when a section of the network has its value or a
  proposal for it (the owner, 2026-12-27; `heldBy` in
  `table/columns.ts`). The Columns menu lists those under "In this network" and the
  rest under "No section has one yet"; a tick shows any of them, until the page is
  read again. A proposed end is a link, decided in Details, and does not bring Last seen
  in. A cell shows the latest accepted value. Created is the day the section
  was added. There is no column for a section's code, or for what Studio works out
  itself: Length, State, Build date, Traced by. No menu offers those four
  (`askedOnly`); a filter or a group by one still works when the Agent or a link sets it.
  Build date is typed in Details only.
- A column that is not an attribute says so in a small word after its name: "record"
  (Created), "link" (the pipeline), "maps" (First seen, Last seen); pointing at the head
  names the table it is read from (the owner, 2026-12-27; `origin`
  and `originWords` in `table/columns.ts`). They stand after Section and before the
  attributes, which have no word.
- It brings the section clicked last into view, unfolding its group.
- Only the rows in view are drawn, 12 either side (`table/table-body.tsx`,
  `@tanstack/react-virtual`); empty rows stand in for the rest. What it lists is
  `table/table-items.ts`, a flat list of group heads, sections and Show more. Counts, the
  footer, filter, search, sort and group work over every section; a row with focus stays
  drawn. The browser's own Find does not reach a row that is not drawn; the table's Search
  does.
- A column's footer is a figure a person acts on: how many sections, how many are Unknown
  (a click filters to them), the range of years. No "Unique values"
  (the owner, 2026-12-13; `table/columns.ts`). The footer follows the last row.
- Tests see rows because `src/test/setup.ts` gives the scroller
  (`data-slot="table-scroller"`) a height. Time the table with `pnpm measure:table` on a
  production build, `GPU=1`: headless Chromium without the card draws the map in software
  and its cost lands on every action.
- Below 512 the table bar's Filter and Group are icons; below 448 its title goes too, and
  its count gives way to an open search.
- "Waiting for review" (`needsDecisionOnly`) keeps sections with a claim of their own
  waiting (`claimWaiting`); a proposed link alone does not pass. While it is on the
  table is one row per claim waiting (`table/waiting-table.tsx`, chosen by
  `table/studio-table.tsx`): Section, Fact, Now, Proposed, Source, Found by, oldest
  first; a click opens Details at that fact; nothing is decided in the table.

## Filters

- They live in the table's filter (`table/filter-builder.tsx`): the left list's choice
  first, then one row per fact asked about. The filter and the Group menu offer what the
  table shows, from one list (the owner, 2026-12-28; `useHeldColumns` in
  `table/use-shown-sections.ts`): the columns some section of the network has a value or
  a proposal for. Section is searched by words, Created by day. There is no "Any of these" for a person; a group
  the Agent sends (`any_group`) still shows. A number with units filters in the
  attribute's base unit.
- The map bar shows "Filter · n" while filters are on, and it opens the table with its
  filter open (`filtersOpen` in the store); n also counts the left list's choice,
  `scope` and the search (`useFilterCount`), and the choice is not repeated there as a
  chip.
- The facts a row can ask about come from the table's columns (`table/filter-facts.ts`),
  and every column has a `filter`; a new attribute in the rules file comes into all three
  by itself (`new-attribute.test.tsx`).
- The filters set whole, by the Agent or a link, are one entry each in `filters.ts`
  (when it is on, what turns it off, its chip, what it asks of a section). Adding a
  filter there: its fields and setter in the store, its words in `url-state.ts`, its key
  in `FILTER_KEYS` and its entry in `FILTERS`; `filters.guard.test.ts` fails until both
  agree.
- A tracer is filtered by store's id of the person, never the name. The name is shown on
  the screen and goes nowhere else.

## The link

- The view is in the address (`url-state.ts`): the network, what the list chose, the filters and
  their rows, the search, the table's group, order and whether it is open, the map
  position, and one section or pipeline. Not layout, and not `scope`: a link opens on
  all. What an older link carried and the screen no longer has is read past, never an
  error. Add a field there when adding a filter.
- No test or screenshot uses a real name in a URL; a person is named in a URL by store's
  id, never by name.

## What goes with a question

- The "Context for this chat" card above the message box says it, and
  stands only while something is selected, attached by hand or handed over, or sections
  are being picked; it goes once the question is sent (the owner, 2026-12-28). Filters
  have a line on it then, and go along without it otherwise. Where the map is goes as
  background while nothing is attached, sent as the view's `map_view` with the place's
  name (a town up to 160 km across, the state further out, `use-map-view.ts`, Mapbox
  reverse geocoding), and is never on the card. A selection taken off or sent does not
  come back until it changes. The card's rules are in `docs/agent-chat.md`.
- Picking (`agentPicking`): a click on a section puts it on the question or takes it off
  and selects nothing; the pick bar stands where the selection bar does
  (`map/pick-for-agent-bar.tsx`); Done or Esc ends it. No editions (the owner,
  2026-12-18).
- Only a pipeline itself is handed over whole (`sectionIds: "all"`); any other group goes
  as its section ids.

## The map's controls

The map's own rules (clicks, halo, key, what is drawn) are in `map/AGENTS.md`.

- They share one size system (`map/map-control.ts`): 30 square buttons, 18 icons, radius
  8, a border and the map control shadow, 6 apart; 12 from the sides. The credits run
  along the foot (Mapbox logo, scale, attribution); the ToolBar sits 12 above the foot,
  with Select, Lasso and Comment only (no Undo, Redo or Bookmark while nothing stands
  behind them). A map control pressed with the mouse gives its focus back, so a key
  after it draws no ring; the focus ring is 2 px, keyboard only (3 on
  some table buttons).
- The column of tiles at the top right (the owner, 2026-12-13): Search a place (a box to
  its left; Mapbox Geocoding v6 forward, five places near the map's centre; a pick moves
  the map quietly), Measure (clicks add points, the distance runs in the person's unit,
  a double click or Enter ends it, Esc cancels, a second press drops it; its readout
  stands to its left) and the Map key last (how lines are drawn, no pipeline colours;
  open, it stands under the tile; this browser remembers it open,
  `studio.map-key-open`). What a tile opens never moves the column.
- On a map narrower than 768 the scale bar stands above Mapbox's logo, and below 576 the
  toolbar stands above the credits.
