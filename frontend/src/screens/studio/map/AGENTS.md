# AGENTS.md: the Studio map

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.
`src/screens/studio/AGENTS.md` opens with what the redesign overturns; it wins over the
rules below.
Paths are written as in `frontend/AGENTS.md`: `src/...` is from `frontend/`; a bare
`panels/`, `map/`, `table/` or `widgets/` is under `src/screens/studio/`.

- There is no hover card on the map (the owner, 2026-12-13): a click on a section
  opens its card at the top right of the map (Figma SectionCard, `6:204`). While the
  pointer is on a table row, a left list row or a button in the chat, the map marks its
  sections' lines with a wide halo (`pointedIds` in the store; never the selection, never
  in the link). The line under the pointer on the map wears the same halo, only when a
  click would pick it: not while dragging, measuring or with the Lasso. The halo has its
  own small source: a filter on the sections' source makes Mapbox rebuild every line.
- Where lines run close together, a click and the halo take the nearest one, not the one
  on top; within 2 px of each other the one at full strength wins (`map/nearest-line.ts`).
- When a click opens a panel, the place clicked stays under the pointer, or moves just
  far enough to stay on the map (`map/keep-in-view.ts`).
- Lines are at full width from zoom 7 and thin evenly to half at zoom 4, so a whole
  network can be read; heavy stays twice thin. Not in Figma yet.
- The map key (`map/map-key.tsx`, Figma `239:10993`) replaces the layers popover and
  the legend: every section solid, Heavy and Thin (in a pipeline, in none; the two
  weights are `LINE_WEIGHT` in `components/line-key.tsx`, and colour is never used for
  this), Dashed (proposed by a tool, with an eye), Faint (sections the filters leave
  out, with an eye, off until asked for) and Blue (selected). The two eyes are kept in this browser (`studio.map-key`). The
  map sorts sections by the filters one by one; a faint line cannot be clicked. What
  the switch leaves out is not faint: it is not drawn at all and cannot be clicked.
- The map cannot read CSS variables: colours go through `map/map-colors.ts`, which reads
  the tokens. No raw colour in map code either.
- On the map a click selects one section, replacing the selection; a second click on
  it leaves it selected. With Cmd held on a Mac, Ctrl elsewhere, a click adds a section
  or takes a selected one off (`map/click-selection.ts`; the owner, 2026-11-15). A click
  on empty map clears the selection (it never widens it to the
  pipeline or the edition the section is in); with the key held it changes nothing. The key
  does nothing in the right panel or the Lasso. While exactly one
  section is selected and the Select tool is in hand, a quiet line at the top centre
  of the map names the key ("Hold Cmd to select several"): under the SelectionBar
  when that shows, never by the tools, no border or shadow (the owner, 2026-11-15);
  it takes no click.
- Every selection, whatever made it (the map, the list, a link, the chat), shows the
  `SelectionBar` ("Ask the Agent") at the top centre of the map, also when the map has
  no token (`AgentBar`; `agentBarShown` in the store). Esc or Ask puts it away for that
  selection (`agentBarDismissed`); the next selection brings it back. No caller offers
  it: a new way to select needs nothing for the bar.
- Ctrl and drag turns the map (the owner, 2026-11-13); "Reset north" in the zoom group
  turns it back. The map never tilts. On a Mac, Ctrl and click is a right click, so the
  map swallows it and the menu does not open. The turn is not in the URL.
- A move the app makes to show a selection is quiet (`requestFit` without `follow`): it
  does not change the "in view" list. Pass `follow` only when the person asked to go
  somewhere (search hit, the app name in the breadcrumb).
