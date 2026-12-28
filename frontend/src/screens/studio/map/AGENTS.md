# AGENTS.md: the Studio map

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.
The selection bar and the map's controls are in `src/screens/studio/AGENTS.md`.
Paths: `src/...` is from `frontend/`; any other path (`panels/`, `map/`, `table/`,
`widgets/`) is from `src/screens/studio/`.

- There is no hover card on the map (the owner, 2026-12-13): a click on a section opens
  Details in the right panel. While the pointer is on a table row, a left list row or a
  button in the chat, the map marks its sections' lines with a wide halo (`pointedIds`
  in the store; never the selection, never in the link). The line under the pointer on
  the map wears the same halo, only when a click would pick it: not while dragging,
  measuring or with the Lasso (with the Lasso it does show while a section is being
  picked for the Agent). The halo has its own small source (`map/section-lines.tsx`): a
  filter on the sections' source makes Mapbox rebuild every line.
- Where lines run close together, a click and the halo take the nearest one, not the one
  on top; within 2 px of each other the one at full strength wins (`map/nearest-line.ts`).
- The map changes size once each time a side panel opens or closes
  (`map/use-map-stage.ts`): it keeps its size under a panel that opens and takes the new
  one once the slide, and any move of the map, has ended; before a panel leaves it has its
  full size already. Mapbox's own resize tracking stays off.
- When a click opens a panel, the place clicked stays under the pointer, or moves just
  far enough to stay on the map (`map/keep-in-view.ts`).
- Lines are at full width from zoom 7 and thin evenly to half at zoom 4, so a whole
  network can be read; heavy stays twice thin.
- The map key (`map/map-key.tsx`) has three rows: in a pipeline (heavy),
  Unplaced (thin) and Proposed (purple, dashed), then the chat's colours while there are
  any. No line says a value is Unknown: almost every section has one, so it said nothing
  (the owner, 2026-12-28). Weight says placement and colour never does; the
  widths are `LINE_WIDTH` in `map/map-line.tsx`, read by the map and its key.
- What the filters leave out, and a hidden pipeline, is not drawn. What the left list's
  choice or `scope` leaves out is drawn faint, as is what the chat fades
  (`map/section-features.ts`). A faint line can be clicked; the Lasso does not catch it.
- The map cannot read CSS variables: colours go through `map/map-colors.ts`, which reads
  the tokens. No raw colour in map code either, except the colours a person picks for a
  pipeline (`PALETTE` in `map/pipeline-style.ts`).
- On the map a click selects one section, replacing the selection; a second click on it
  leaves it selected. With Shift held, or Cmd on a Mac and Ctrl elsewhere, a click adds
  a section or takes a selected one off (`map/click-selection.ts`; the owner,
  2026-11-15). A click on empty map clears the selection (it never widens it to the
  pipeline or the edition the section is in); with the key held it changes nothing. With
  the Lasso, Shift held at the release adds what it caught. Only Help names the key.
- Every selection, whatever made it (the map, the table, a link, the chat), shows the
  `SelectionBar` at the top of the map, also when the map has no token (`AgentBar`;
  `agentBarShown` in the store). Esc (only where there is a map) or Ask puts it away for
  that selection (`agentBarDismissed`); the next selection brings it back. While
  sections are picked for the Agent, the pick bar stands in its place. No caller offers
  it: a new way to select needs nothing for the bar.
- The map never turns or tilts, so there is no "Reset north".
- A move the app makes to show a selection is quiet (`requestFit` without `follow`): it
  does not change the store's `view`. Pass `follow` only when the person asked to go
  somewhere ("Zoom to", the network's name in the trail). A place picked in the search
  moves the map quietly too.
- Esc does one thing at a time, in a fixed order (`escOrder` in `map/studio-map.tsx`,
  walked by `map/use-map-keys.ts`): the loop, picking for the Agent, the place search, a
  measurement, the Agent's answer (its panel stops it), the selection bar, the Lasso
  (`escLast`). While a geometry is edited, the drag under way and then the edit go before
  the Agent's answer. A new thing that Esc closes joins that order.
- Each mode's clicks and moves are in one file beside the map: `map/use-select-click.ts`,
  `map/use-lasso.ts`, `map/use-measure.ts` and `map/use-pick-for-agent.ts`.
  `map/studio-map.tsx` says which of them answers a click (`onClick`): the first that is on.
- What the map draws is, in order, `map/section-lines.tsx` (the halo, the lines,
  the selected ones), `map/measure-line.tsx` and `map/proposed-lines.tsx`, as they stand in
  `map/studio-map.tsx`. A layer added once the map is open goes on top of them all, unless
  it says which one it goes under (`beforeId`).
- A section's geometry is edited on the map only, never in Details (the owner,
  2026-12-27). "Edit geometry" (the tool bar, the selection bar's menu)
  shows for one selected section, whatever map it was traced from (`map/traced-map.ts`).
  - One bar in the ToolBar's place: Undo, Redo, Cancel, Save, nothing else. What a person
    needs to know is one line at the top of the map (`map/geometry-edit-bar.tsx`); saved,
    failed and "not changed" are toasts, over the bar while it shows (`--toast-bottom` in
    `src/index.css`).
  - A click elsewhere never leaves the edit: it says "Save or cancel first".
  - The rules of moving points (joined ends move together, steps, snapping) are pure, in
    `map/geometry-edit.ts`; the edit under way is `map/geometry-edit-session.ts`; keys,
    pointer and saving are `map/use-geometry-edit.ts`; what is drawn is
    `map/geometry-edit-layers.tsx`.
  - A save writes every moved section or none. After someone else's change the next Save
    replaces theirs, drawn grey. A save with no answer is sent again as it was, with its
    keys, before anything newer; until its answer is in, nothing says that nothing changed.
  - A line and the claim it is come from one read of the network (`lineClaimId`), never the
    claim from Details, which is read later: or a save would replace a line nobody saw.
  - The pointer is told in the window's pixels and the map draws in its own: the
    interface is zoomed, so a distance is divided by `drawnScale`.
- Pointing at a History entry that replaced a line draws the earlier one, thin and grey
  (`earlierLine` in the store, `map/earlier-line.tsx`).
- The map's credit has no wordmark, and the scale bar labels its two ends only (the
  owner, 2026-12-13; `map/map-attribution.tsx`, `map/scale-bar.tsx`).
