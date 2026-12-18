# Plan: the new app mark, and the mark as the Agent's status

2026-12-13. Not reviewed. Measured on `studio` `origin/main` at `0765105`.

Design: canvas "Lineage Studio logo", boards A (the mark), H (four states), I (five
moments). SVG exports: workspace `docs/design/logo/`. Not in Figma yet.

## Goal

- Replace today's app mark (the `section` icon on a blue square) with logo A.
- Let the mark move to say what the Agent is doing: thinking, searching, settled.

## What exists (measured)

- App mark drawn twice, by hand: `top-bar.tsx:135`, `sign-in-card.tsx:36`. No shared part.
- No favicon. `frontend/public/` holds fixtures only; `index.html` has a title, no icon link.
- Agent's sign is the `ask` icon (spark): 7 uses outside tests. Rail item at
  `studio-screen.tsx:493`.
- Targets: `panels/agent-search-card.tsx`, `panels/empty-chat.tsx`, `components/rail-item.tsx`,
  `sign-in/editions-panel.tsx`.
- Motion rules: `docs/design-system.md` "Motion" (line 192); reduced motion = plain fade.

## Key decisions

- **KTD1. One component, `AppMark`.** Props: `size`, `tone` (brand | agent | plain),
  `state` (idle | thinking | searching | settle | grow). Inline SVG, three paths,
  `currentColor`. Nowhere else draws the mark.
- **KTD2. Motion in CSS only.** Keyframes in `index.css`, picked by `data-state`. No
  animation library, no new dependency.
- **KTD3. A state never stands alone.** The mark is `aria-hidden`; the word beside it
  ("Searching", "Agent") carries the meaning. Purple only where the Agent speaks.
- **KTD4. Reduced motion: the still mark.** No loop, no fade loop.
- **KTD5. Figma first for the static mark** (code follows Figma); the moving states are
  built ahead of Figma and noted as such, like earlier Agent work.

## Pull requests, in merge order

### PR 1. The mark, still (pure addition + two swaps)

- Add `components/app-mark.tsx` + stories (sizes 16, 20, 24, 32, 64; three tones).
- Swap the two hand-drawn marks for it. Top bar and sign-in card only.
- Add `public/favicon.svg` (blue tile) + `<link rel="icon">` in `index.html`.
- Figma: add AppMark to the library page, replace the mark on frame `24:3` and section 19.
- Tests: story per size and tone; RTL: top bar and sign-in card still name the app.
- Verify: approved screenshots change in top bar and sign-in only; re-approve those.
  `pnpm check` in the Playwright image.

### PR 2. The mark, moving

- `state` prop + keyframes: thinking (lines light in turn, 1.8 s), searching (lines
  traced, 2.6 s), settle (once, 0.5 s), grow (line by line).
- Story per state. Play function: under reduced motion no animation is set.
- Check first: how the visual run treats running animations (freeze or skip the
  moving stories). Decides whether moving stories get screenshots.
- No use in the app yet. Nothing a person sees changes.

### PR 3. In the Agent

- Search card: mark (agent tone, searching) beside the bar while a search runs; still
  when done or stopped.
- Empty chat: mark settles once when the panel opens.
- Agent's messages: 24 px mark, agent tone, beside the word "Agent".
- Rail: Agent item shows the mark; thinking state while an answer or search runs.
  `RailItem` takes an icon name today: refactor first so it takes a node (own commit,
  "Refactor: ...", stories untouched), then the change.
- Tests: RTL on the panel: card shows "Searching" with the mark while running, not
  after; rail item marked busy (`aria-busy`) while running.
- Sparkles (board J, owner's idea, 2026-12-13): new icon `sparkles` (one large and two
  small four-point stars, filled, soft corners) on the four Ask actions: selection bar,
  right-click "Ask", citation dialog, Help menu. Rail takes the mark. The proposal
  reference in `agent-panel.tsx` keeps `ask`. Icon set is stroke-only today: filled is
  a departure, say so in the icon's note. Figma Icons page first.

### PR 4. Outside the Agent

- Sign-in: mark grows line by line once on load. No years.
- Browser tab while a search runs. Check first: Chrome is believed not to animate SVG
  favicons (from memory, not verified). If so: swap to a still "busy" favicon and
  prefix the title, no animation.

## Not in this plan

- Unknown-to-Cited animation (owner removed it, 2026-12-13).
- Other logo directions (B to G), colourways.

## Not covered by tests

- How the motion looks and feels: by eye in Storybook, before and after.
- The favicon in real browsers: by hand in Chrome, Firefox, Safari.

## Unresolved questions

1. Which board did the link mean? Plan assumes A + H + I.
2. ~~Spark icon: where?~~ Proposed on board J: mark on the rail, sparkles on the four
   Ask actions, spark kept on a proposal. Owner to confirm. Sparkles filled or stroked?
3. Purple mark as the Agent's face: yes? Logo stays blue elsewhere.
4. Loops run 1.8 to 2.6 s; design-system Motion says 150 to 200 ms, one-off. Allow
   loops for "working" states, or shorten?
5. Rail while working: animate, or too much beside the search card?
6. Tile colour: app blue `#4264fb` (plan), or ink with blue from board F?
7. Draw H and I in Figma before PR 2, or build ahead and draw after?
8. PR 1 now, on its own? It is independent of the rest.
