# AGENTS.md: Lineage Studio frontend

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
>   by cite, 3 Dec 2026" under it (`data/history.ts`). The Agent's "Who changed one fact"
>   follows the same rule.
> - A proposed claim is decided in Details: opened, it shows its source and who found
>   it, then Accept and Reject (`details/proposal-decide.tsx`, through `decide-claim` and
>   `panels/use-decision.ts`). Accept adds it beside the other values, never in their
>   place; the warning mark says when two cannot both hold. No Undo. A typed value is
>   accepted at once, as before.
> - What goes with a question (plan `2026-12-14-003`, C12; Figma `122:291`): what is
>   attached, and where the map is as a chip ("Around Tulsa", `use-map-view.ts`,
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
> - The palette is Lineage's own (2026-12-13): the logo's electric blue, moved off
>   Mapbox's `#4264fb`, to `#2463df`, a slate ramp leaning to it, and radii 4, 6, 8, 12, 16. No colour or radius is taken from another product.
> - The whole interface is drawn 10% larger than the design (the owner, 2026-12-14):
>   `--ui-scale` in `src/index.css` zooms the page, Storybook included. A height that
>   fills the window is `h-window`, never `h-svh`, which the zoom would make too tall.

The web app for reviewing traced pipelines: a map desk where a person checks sections,
attaches cited claims and decides on what the AI proposes. This directory is the React
app. State as of 2026-11-13: the theme exported from Figma and one screen, **Studio**,
working read-only on fixture data or, with `VITE_DATA_SOURCE=store`, on a local Lineage
store. More screens will follow; each gets its own directory under `src/screens/`.

What Studio does today: gives every section a status; lists pipelines (and the ones
only proposed) in one list and every section in another, with counts by status, search
and filters; shows a pipeline's own name, owner and operator, each with its period, and edits each in place, the name too; widens that list into a
table; selects sections across pipelines by row boxes, clicks on the map or a Lasso;
shows the selection's claims grouped in the right panel, and one claim in full with
its sources (what each does for the claim, and a map's edition and date) and any
proposal, among them an end or a cut that store proposes for a section; hands a selection to the Agent
chat as references; shows all of the network, only its pipelines or only the sections
in none, by one switch above the list; keeps the view in the
URL; walks a first-time visitor through the screen with a Help tour, and explains each
area and the words in a Help dialog; lets a person ask the Agent about a section, a
claim, a source or a proposal with questions that only read, keeps a sent question in
the thread, and shows an answer's statements with what each rests on; makes pipelines,
edits them and their sections and removes sections from them, each in a modal opened from the
right-click menu (2026-11-22, Figma section 20). The Agent's inbox, where a person
decides what tools proposed (pipelines, ends, candidate claims; 2026-11-15, plan 005),
is built and tested but switched off (`panels/inbox-shown.ts`; the owner, 2026-11-22). The repo `README.md` one level
up shows it with screenshots; keep those current when the screen changes visibly.

The workspace `AGENTS.md` two levels up holds the project-wide rules and the full Figma
notes. This file wins for anything inside this directory.

## Stack

- Vite, React 19, TypeScript (strict). A client-only single-page app. No server
  rendering, no server components.
- Tailwind v4, configured in CSS (`src/index.css`); there is no `tailwind.config`.
- shadcn/ui, style **base-nova** (Base UI primitives, not Radix). `components.json` is
  the record.
- Map: Mapbox GL JS through `react-map-gl/mapbox`, stock light style. Needs a public
  token in `.env.local` (see `.env.example`); without it the app runs and says so.
- State: one small zustand store per screen. Data validated with zod.
- Tests: Vitest and React Testing Library in jsdom; Storybook 10 stories with play
  functions, run as Vitest tests in a real browser (Playwright Chromium), each also
  checked for accessibility; Playwright for
  the user flows (`e2e/`).
- pnpm. Node 22.

## How to work here

The workspace `AGENTS.md` two levels up says how, in three sections; they hold here:

- **A pure refactor before the change.** When a change has to reshape code, first
  freeze behaviour with tests through the screen (no app code), then refactor with
  those tests untouched ("Refactor: ..." commits), then make the small change, then
  delete the freezing tests that are not the specification.
- **Judge the tests by coverage of what changed.** `pnpm coverage`: lines and branches
  of the files a change touches. An uncovered branch gets a test that says what the
  code must do, or the code goes. No test written only to colour a line.
- **Two kinds of test.** React Testing Library for behaviour with the screen's data
  (act as a person: `userEvent`, find by role and name, check what shows; never
  state, hooks or class names). Stories with a play function for a component's
  states (`*.stories.tsx` beside it; `storybook/test`'s `expect`, `fn`, `screen` for
  a popup; every step awaited and setup in `beforeEach`, both checked by lint). Nothing
  checked twice.
- **A new component comes with its tests, in the same change.** One with states a
  person can see (anything in `src/components/`, and a panel part that takes props:
  a control, a row, a chip) gets `*.stories.tsx` beside it: one Storybook entry per
  component, titled by where it lives (`Parts/…`, `Studio/List/…`,
  `Studio/Filters/…`); one story per state, named for the state; a play function on
  a state reached by acting; a JSDoc line on the component, on each prop and on each
  story saying why it exists. A story renders the component with its own props (a
  controlled one through `controlled()` in `src/test/controlled.tsx`), so its docs
  show real usage. Every story is also checked for accessibility (axe, through
  `@storybook/addon-a11y`); a problem fails the test. Only a token question for
  Figma may be set to `a11y: { test: "todo" }`, with a comment saying which. A
  panel, or anything that needs the screen's data and store, gets an RTL test
  instead; a pure function, a unit test. A visible change to a component updates
  its stories. The pull request reports coverage of the changed files.
- **The UI test pipeline** (Storybook's UI Testing Handbook; `.github/workflows/frontend.yml`,
  three jobs on every pull request): `check` (everything in `pnpm check`: unit and RTL
  tests, every story's play function and accessibility), `storybook` (it builds on its
  own) and `e2e`. There is no screenshot comparison and no approved screenshots in
  the repo (the owner, 2026-12-12): a visible change is checked by its stories' play
  functions and axe, and by looking at it in Storybook.
  - **User flows** (`e2e/`, Playwright, `pnpm test:e2e`): the built app on the
    sample, no store and no map token. Only flows a person cannot do without
    (open Studio, the switch and its link, a filter and its chip, a selection
    across a switch); everything else is a story or an RTL test. A flow that
    lands gets one here when it crosses panels.

### Storybook for agents (MCP)

`@storybook/addon-mcp` serves the components to an agent while `pnpm storybook`
runs: the `storybook` MCP server in `.mcp.json`, at `localhost:6006/mcp`
(storybook.js.org/docs/ai; a preview feature). It reads each component's props from
its TypeScript types and JSDoc (`features.componentsManifest`). When working on a
component that has stories:

- Look it up first: `docs-list`, then `docs-show` for its props and examples. Use only
  props that are documented or shown in a story; a story's name is not a prop name. If
  a prop is not there, do not guess from other libraries: ask.
- Before writing or changing stories, read `get-storybook-story-instructions`. The
  rules above win where they differ.
- Check the work with `test-run` on the stories touched (it runs their play
  functions), then `pnpm check`.
- If Storybook is not running, start it (`pnpm storybook`) or say the tools are
  missing; do not work around them.

## Layers

`src/data` (the network, its rules, the reads; shows nothing), `src/components` (parts
that show things; may use data's words and types), `src/screens` (puts them together),
`src/lib` (knows nothing of the rest), `src/test` (tests only). data imports no screen
or component, components import no screen, the app imports no test code, and no two
modules import each other at run time. `pnpm boundaries` checks it; the rules and what
to do instead are in `.dependency-cruiser.cjs`. Tests and stories may cross layers.

## Done means green

`main` takes a change only through a pull request whose checks all pass, with the
branch up to date with `main` (the ruleset on `main`; nobody bypasses it). The
checks: frontend-check, frontend-storybook, frontend-e2e,
frontend-image, agent-check, agent-image, dependency-review.

- When a change is done, run `pnpm check`. Fix what it names and run it again; after
  three tries that still fail, stop and say what fails and why.
- A branch that will grow over days opens its pull request early, as a draft, so
  CI runs on it all along.

## Commands

| Command                             | Does                                                               |
| ----------------------------------- | ------------------------------------------------------------------ |
| `pnpm dev`                          | Dev server                                                         |
| `pnpm build`                        | Type-check and production build                                    |
| `pnpm check`                        | Everything below, in order. Run before calling work done           |
| `pnpm tokens:check`                 | `tokens.css` matches the Figma export                              |
| `pnpm typecheck`                    | `tsc -b`                                                           |
| `pnpm lint`                         | ESLint                                                             |
| `pnpm format:check` / `pnpm format` | Prettier                                                           |
| `pnpm test`                         | Vitest, once: the unit tests and every story                       |
| `pnpm coverage`                     | The same, with line and branch coverage per file                   |
| `pnpm test:e2e`                     | The user flows in Chromium, on the built app and the sample        |
| `pnpm storybook`                    | The stories, to look at beside Figma; MCP for agents (port 6006)   |
| `pnpm build-storybook`              | Storybook as a static site in `storybook-static/`                  |
| `pnpm fixtures:sample`              | Rebuild the invented sample `public/fixtures/sample.json`          |
| `pnpm fixtures:large [n]`           | Write n invented sections (10,000) to `public/fixtures/large/`     |
| `pnpm measure:table <url>`          | Time the table on a built Studio (`GPU=1` draws with the card)     |
| `pnpm tokens:build`                 | Regenerate `src/styles/tokens.css` from `tokens/figma-tokens.json` |

### When a running Studio shows the latest changes

Before telling someone to look, check which server they have open and whether it has
the change. Find it with `lsof -iTCP -sTCP:LISTEN -P | grep node` and `docker ps`.

| What changed                                                    | Dev server (`pnpm dev`)                                    |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| A file under `src/`, a style, a fixture in `public/`            | Nothing to do: it reloads the page itself                  |
| `.env.local` or `vite.config.ts`                                | It restarts itself; refresh the page                       |
| A variable given on the command line (`VITE_DATA_SOURCE=store`) | Stop it and start it again with the new value              |
| Dependencies (`pnpm install`), a change of branch with new ones | Stop it and start it again                                 |
| It was started from another checkout or worktree                | It serves that one, not yours: start one where the code is |

A value on the command line wins over the same name in `.env.local`, so a server
started with a variable keeps it until it is restarted.

The container (`compose.yaml`, port 8080) is a built image. It never picks anything up:
after any change, rebuild it (`docker compose ... up --build`, or `tools/gas-stack.sh up`
in the workspace). Its `VITE_` values are fixed at build time.

After a restart, confirm before saying it is ready: the page answers, and for a setting,
`curl -s localhost:<port>/src/data/load-network.ts | grep VITE_` shows the value.

## Layout

| Path                       | What                                                 |
| -------------------------- | ---------------------------------------------------- |
| `src/components/ui/`       | shadcn components, added by the CLI                  |
| `src/components/`          | Lineage parts any screen can use, one per file       |
| `src/components/icons/`    | Our icon set, from the Figma Icons page              |
| `src/screens/<screen>/`    | One screen: its layout, panels, map and store        |
| `src/data/`                | Schema, loader and derived values. The API seam      |
| `src/data/store/`          | Reads the Lineage store; adapts it to the schema     |
| `public/fixtures/`         | `sample.json` (invented). `local/` is git-ignored    |
| `docs/fixtures.md`         | The fixture format                                   |
| `docs/design-system.md`    | Where things go; how they look and read              |
| `src/styles/tokens.css`    | Generated theme. Never edit                          |
| `src/index.css`            | Tailwind entry, imports, base layer                  |
| `tokens/figma-tokens.json` | What was read from Figma                             |
| `scripts/`                 | Token generator and checker                          |
| `.agents/skills/`          | Skills; `SOURCES.md` there says where each came from |

## Which skill when

Skills are plain files in `.agents/skills/<name>/`, so any agent can use them. If your
tool does not load skills from that directory by itself, open `SKILL.md` in the matching
directory and follow it before starting the work.

| Doing                                                                    | Skill                    |
| ------------------------------------------------------------------------ | ------------------------ |
| Building anything from the design; need a node id, token or naming rule  | `lineage-figma`          |
| Adding, updating or composing a shadcn component; chat UI; forms         | `shadcn`                 |
| Designing a component's API; too many boolean props; compound components | `composition-patterns`   |
| Writing or reviewing React code for performance                          | `react-best-practices`   |
| Animating between states, panels or list changes                         | `react-view-transitions` |
| Reviewing UI for accessibility and interface quality                     | `web-design-guidelines`  |
| Keyboard, focus or selection behaviour of a part shadcn does not provide | `ui-sdk`                 |

The Figma plugin's own skills (`figma-design-to-code`, `figma-use`) are installed for the
user, not in this directory. Use them for the mechanics of reading and writing Figma.

## What in the vendored skills does not apply here

This is a Vite SPA. The Vercel skills are written for Next.js as well. Do not follow:

- `react-best-practices`: every `server-*` rule, anything about React Server Components,
  server actions, `next/dynamic`, `next/image`, route handlers, `React.cache`, `after()`.
  For `bundle-dynamic-imports` use `React.lazy`. The `async-*`, `bundle-*`, `client-*`,
  `rerender-*`, `rendering-*`, `js-*` and `advanced-*` rules apply.
- `react-view-transitions`: `references/nextjs.md` and anything about `next.config` or
  the App Router. Check first that the installed React exports `ViewTransition`; if it
  does not, say so and do not switch React to a canary build without asking.
- `shadcn`: where it mentions `"use client"` or RSC, ignore; `rsc` is false here. Where
  it says dark mode, see below.
- `ui-sdk` (installed 2026-11-13 as a trial; beta): standard controls stay shadcn on
  Base UI, because Figma is specified against it. Do not replace a shadcn component with
  a ui-sdk one, do not import `@ui-sdk/core/web.css`, and ignore its "a hand-written
  `role=` is a bug" rule for parts that already exist. Use it only for the behaviour of
  a Lineage part that shadcn does not cover (the pipeline list, the sections tree), and
  only when asked to move that part over. Nothing uses it yet.

## Rules

**Design**

- Where a thing goes (Figma page or section, code folder, doc) and how it looks and
  reads (colour roles, type, space, motion, words) is `docs/design-system.md`. Read it
  before drawing, building or placing any part; keep it true in the same change.
- Figma is the reference. Read the `lineage-figma` skill before building from it.
- Tokens only. No raw colour, radius, shadow or font size in components. If a value is
  missing, it is missing in Figma: say so; do not add a one-off.
- Use `type-ui-*` for text, not a size class plus a weight class.
- One light theme. There is no dark mode. Do not write `dark:` classes. The ones inside
  shadcn components are inert and stay untouched.

**shadcn**

- Add components with `pnpm dlx shadcn@latest add <name>`; do not hand-write a copy.
- Change how a component looks through tokens first. Edit a file in `src/components/ui/`
  only for something tokens cannot express, and keep the edit small.
- After `shadcn add`, check `src/index.css`: the CLI may write colour variables back
  into it. Remove them; `tokens.css` owns the values. Then run `pnpm tokens:check`.

**Structure**

- A screen lives in `src/screens/<name>/`. Things only that screen uses stay there
  (panels, map, store). A part moves to `src/components/` when a second screen needs it.
- Components never read a fixture or call `fetch`. They get data from the screen's
  data provider (`studio-data.tsx`), which gets it from `src/data/load-network.ts`. When
  the API arrives, that loader is what changes.
- Counts and statuses are derived in `src/data/derive.ts`, never stored or hard-coded.
  They read a section's `values` (one per claim row: the value and how many proposals
  wait), which is what store's list gives and what the sample's claims are reduced to
  by `claimValues`. Never `claims` for a count or a filter: they take a `ListedSection`,
  which has none, so the compiler refuses it.
- On store's data a section's claims, citations and proposed ends in full are its
  detail (`src/data/detail-store.ts`; plan `2026-11-21-001-feat-studio-store-light-loading`). Opening Studio reads the
  sections' rows, the links of the network and its lines: a handful of requests, none
  per section. The opening network is read at once (`src/data/open-store.ts`): which
  other networks store holds is asked only after that read, since those questions cost
  store as much as the list and held the screen back about 2 s (measured 2026-12-06).
  The map's code is fetched beside that read, not after it (`map/map-code.ts`), and so is
  the Agent conversation's (`panels/agent-conversation-code.ts`: the service's client, a
  chunk of its own the sample never loads). The table's code (`table/table-code.ts`) and the US state outlines
  (`loadStateOutlines` in `src/data/us-states.ts`, which `loadNetwork` waits for) come
  the same way; tests and Storybook load both before they run. On store's data that read starts while
  `SessionGate` still asks who is using Studio (`StudioLoading`), never after; nothing read
  shows before there is a session. Until the network is in, the screen's frame is drawn
  with each region's skeleton where its content will be, the same size, so nothing moves
  when it comes (`Frame busy`: the Agent's head, thread and a disabled box, the list's
  heading and eight rows, the table and the right panel if open, a pulsing trail step
  when the link names a section); the pulse stops under reduced motion. A section's detail is read when something needs it
  (`useSectionDetail`: the opened section, its claim, the citation pop-up, the Agent's
  inbox when it opens), several sections per request. While it is read, the value
  shows and only the sources pulse (shadcn Skeleton); nothing reads Unknown because it
  is not read yet. A failure says so in that panel only, with Try again. After a write
  the network is read again and kept details stay shown until read again. The sample
  holds every section's detail already. `to-network.ts` words the list's values and
  the detail through the same functions; a test checks they agree on answers store itself
  recorded (`src/test/store-recorded.json`, invented data; re-record with store's
  `test_record_answers_for_studio` after a change to its reads).
- A claim a section has through a confirmed link (store's scope: a line traced as gone
  a person matched to it, the section it was split from) is its history, never a
  merge: each citation of it carries `inheritedFrom`, and the claim detail says where
  it comes from.
- Data comes from a fixture or from store, chosen by `VITE_DATA_SOURCE`, and only through
  `loadNetwork()`. One never stands in for the other when it fails. The app reaches store
  at its own `/store` path, and nothing in the browser holds a token: on store's data a
  person signs in with GitHub through the gate (plan `2026-11-21-003`), which adds their
  token on the way. Locally (`VITE_AUTH=local`) the dev server and nginx send a fixed token that a store started with the fake
  GitHub (`dev/fake-github`) takes as "Local developer", who reads and decides. Only that
  build's image gets the nginx config that adds it (`nginx.local.conf.template`); any other
  image serves the files alone and leaves `/store` and `/agent` to the gate. No token,
  and no name starting with `VITE_` that holds one, ever goes in the code or the bundle.
- Sign-in (`src/screens/sign-in/`, Figma section 19, `425:15687`). `src/data/session.ts`
  says who is using Studio (`loadSession`: the sample, Local developer, signed in, signed
  out, in no team) and is the one place a sign-in ending is heard: every request
  to `/store` goes (and the Agent's client) through `studioFetch`, which sends
  `X-Studio: 1` and, on a 401 or a read refused with 403 (out of the team) while signed in,
  raises "Sign in again" over the screen; a 403 on a write stays that write's error. It is kept in
  `session.ts`, so one that comes back before anything listens is not lost (`SignInAgain`, `425:15755`), the view kept in the URL. `SessionGate`
  shows the sign-in page in place of Studio until there is a session; nothing of store's
  shows before. The page is one card in the middle of a picture of Studio's basemap (`sign-in-backdrop.tsx`,
  `sign-in-map.tsx`, `assets/basemap-us.webp`): no map library and no map token load before sign-in. The
  picture covers the window, muted under a pale veil, and an invented network that grows by map edition is
  drawn over it (`growth.ts`, which also places a longitude and latitude on the picture), with two invented
  people's pointers. The gate sends a sign-in that did not end in a session back with
  `?sign_in=not_in_team&login=` or `?sign_in=failed`; `signInReturn` reads it once and the
  words leave the address. `SessionGate` hands the session down (`SessionContext`); the
  top bar's right end shows who it is (`screens/studio/account/`: `AccountMenu`, Figma `459:16690`; parts
  `AccountButton` and `PersonAvatar`): every menu holds "Lengths in" (Miles, Kilometres);
  signed in, the avatar and name open a menu with the
  GitHub login and Sign out (`signOut`: `POST /auth/logout`, then the same view loaded in
  place; if the gate does not answer, the person stays signed in and a toast says so);
  Local developer, a grey avatar and a menu that says there is no sign-in; on the
  sample, an invented person and the same.
- Writing (plan 005). `src/data/store/write.ts` is the frontend's only place for store's
  write shapes: pure bundle builders (`placeBundle` makes a pipeline, adds to one, moves
  and removes: the membership left is rejected, the new one confirmed, in one bundle;
  `decideMembershipsBundle`; `mergeBundles` sends several parts as one), the reviews, and
  refusals in words (`WriteError`: "Couldn't save. Nothing was changed." and the reason,
  kept apart as `reason`; nothing a person reads names store). A person's typed values
  are a bundle part (`editsBundle` in `write-edits.ts`), for a section or a pipeline's
  Name, Owner and Operator (`PIPELINE_KEYS`), cited to the "Studio edit" source. Every
  new row has an external key from the action's key, made when the person presses it, so
  a retry makes nothing twice. `src/data/changes.ts` holds every change as one type
  (`Change`: `place`, `members` for a pipeline's sections added and removed in one save,
  `edit-pipeline`, and the decisions): `applyChange` makes it in memory on the sample (tests, demo),
  `sendChange` sends it to store; `change()` on the data provider picks one and, on
  store, reads the network again once store answers. Nothing shows as done before that.
  A section is in one pipeline for its whole life: leaving one says it was wrong. A
  proposed pipeline is decided whole; a confirm leaves a section already in another
  pipeline where it is, with its proposal (D2).
- `src/data/store/to-network.ts` is the only place that knows store's shapes. It shows
  accepted claims as cited values, candidate claims as proposals and everything else as
  Unknown. A `line` is a pipeline: a section is in it once its `part_of` link is
  confirmed, and a proposed `part_of` link is a proposed membership that changes
  nothing. A pipeline's name, owner and operator are the line's own accepted claims,
  one row per claim, each with its period. A section's own owner, operator and name
  are its rows; with none it reads its pipeline's (`fromPipeline`), and an own value
  that is not the pipeline's is marked (`factRow` in `src/data/facts.ts`; the owner,
  2026-11-29). It keeps each claim's id and the period it holds for, and each citation's
  role and, for a map, the date the map is as of; a map reading's locator in store is
  the trace file, so it is kept apart as `file`. It never changes a section because of
  an end store only proposes. In the list the one person named is a section's tracer
  (the owner, 2026-11-19); a section's detail names who found, accepted or set each
  claim, for the fact window only (`ClaimEntry`; the owner, 2026-11-29); the proposer
  of a link is kept only when it is a tool. Keep it pure and test it with invented
  answers (`src/test/store-payloads.ts`, `src/test/fact-payloads.ts`).
- A section's facts (studio#21, Figma section 30, `563:24267`; plan
  `2026-11-29-001`). One row per fact, as today; its value is what holds now: the
  latest accepted claim (in force latest, then written last), or every owner together
  (store's cardinality, from the rules file). A warning icon after the value
  (`WarningMark`, in the text colour) marks two claims of a one-at-a-time fact whose
  years overlap or are missing, and a section's own name, owner or operator that is
  not its pipeline's; pointing at it says why in one sentence, which is also its
  spoken label and the fact window's notice. Years that follow each other are history:
  no mark. A fact a section has one value of for its whole life (diameter, by the
  rules file's `fixed_for_life`) follows store instead: two sizes that differ in the
  base unit are marked whatever their years, 10 in and 254 mm are one size, and a size
  with no unit is not compared. The rules are pure, in `src/data/facts.ts`, and the list and the detail word
  a row through them, so the two never disagree. Build date has no claims of its own:
  it is read from accepted status claims (`buildDateOf`): "1939 to 1940", "Under
  construction in 1939", "In service by 1940"; never from a status store's list gives
  a map's date for. The sample's sections get the same rows when the file is read
  (`withDerivedRows` in `schema.ts`). A section lists its links to other sections,
  read only, under its facts ("Other sections", `SectionLinkRow`).
- Evidence is worded in `src/data/evidence.ts`, nowhere else: the role ("Shown on",
  "Not on", "States"), a map's date ("1953 edition, as of 31 December 1953"), a period
  (`formatValid`: "by August 1929", "between 1929 and 1931") and a proposed end or cut.
  No date reads as a bare build year.
- A map only says a line was drawn. Store's status "operational", cited to a map that
  shows the line, is worded "Shown by <the map's date>"; Studio never says
  "Operational" on a map's word.
- A line traced as gone (a removal in store) is never a section: it is in no list and
  no count. A proposed `same_as` link to one is a proposed end, shown as a proposal on
  Last seen; a proposed `overlaps` link is a proposed cut, shown on Geometry
  (`section.proposedEnds`, Figma `211:8081` and `211:8327`). Each says what is proposed,
  by which tool and the score, and counts toward "Proposals waiting". While that
  claim is open the map draws the line traced as gone, dashed. A proposed end would be
  decided in the Agent's inbox, which is switched off, so for now neither a proposed end
  nor a proposed cut has a button anywhere (store would take a confirm of a cut with its
  default cut). Last seen stays Unknown until a person confirms the link in store; then it is
  cited to both maps (Figma `213:8036`).
- There is no hover card on the map (the owner, 2026-12-13): a click on a section
  opens its card at the top right of the map (Figma SectionCard, `6:204`). While the
  pointer is on a row in the right panel, the map marks that section's line with a
  wide halo (`pointedSectionId` in the store; never the selection, never in the link).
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
- The table is hidden for now (`panels/table-shown.ts`; the owner, 2026-11-22): its
  Status column read In progress on every row. When shown it has one Status column: the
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
- Status (Not started, In progress, Sufficient, Done) is computed in
  `src/data/status.ts` from the claims and the rule, never stored. The rule is the
  network's own, not a setting (`requiredFor`: its size fact and when it was built), and
  never holds Owner, Name or Operator (the owner, 2026-11-13; kept by studio#21, R21).
  A proposal waiting is a mark ("Proposals waiting"), not a status. An attribute looked for and
  not found stays Unknown (the owner, 2026-11-13).
- There is no Settings: nothing a person sets may change what others see
  (`top-bar.tsx`). Every section is drawn solid.
- **Lengths are measured in km and said in the person's unit** (the owner, 2026-12-21):
  miles unless they choose kilometres, in the account menu ("Lengths in"), kept in this
  browser (`studio.length-unit`; `screens/studio/units/length-unit-store.ts`). Only words
  change: a route's length, the Length filter, a filter row's numbers and a link's `len`
  stay km, and so does what goes to the Agent (`across_km`, the chips in `looking.ts`).
  The words and the conversions are in `src/data/length-unit.ts` and nowhere else; a
  function that words a length takes the unit and reads km when given none, which is
  how every test but `units/length-unit.test.tsx` runs (`src/test/setup.ts`). A filter
  fact typed in another unit than it is kept in says so with `perUnit`. The scale bar
  runs in ft then mi. What the Agent itself writes (an answer, a widget's figures) is
  still km: the Agent is not told the unit yet. A stated size keeps the unit its source
  gave (a diameter in inches).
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
- The map key (`map/map-key.tsx`, Figma `239:10993`) replaces the layers popover and
  the legend: every section solid, Heavy and Thin (in a pipeline, in none; the two
  weights are `LINE_WEIGHT` in `components/line-key.tsx`, and colour is never used for
  this), Dashed (proposed by a tool, with an eye), Faint (sections the filters leave
  out, with an eye, off until asked for) and Blue (selected). The two eyes are kept in this browser (`studio.map-key`). The
  map sorts sections by the filters one by one; a faint line cannot be clicked. What
  the switch leaves out is not faint: it is not drawn at all and cannot be clicked.
- A section's states (State filter) come from its line and the Census outlines in
  `us-atlas` (`src/data/us-states.ts`), worked out when first asked. Where a line lies
  is not a claim and needs no citation. Company counts a section's own Owner claim as
  well as its pipeline's owners.
- The year of an edition is when a map first shows a line ("First seen"). It is never a
  build date.
- An edition is one year's printing of the source map. No edition is in force: there
  is no select, and the list and the map show the whole network, a section a later map
  no longer shows among them (its Last seen says so). Done means sufficient data and
  in a pipeline.
- The map cannot read CSS variables: colours go through `map/map-colors.ts`, which reads
  the tokens. No raw colour in map code either.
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
- In the list, Ctrl or Cmd and a click on a row adds it to the selection or takes it off
  and leaves the map where it is, as the box and Space do. A plain click still selects
  just that row and fits the map.
- The composer's attach button, and "#" at the start of a word, open a picker of
  pipelines and sections; a pick attaches it.
- Ctrl and drag turns the map (the owner, 2026-11-13); "Reset north" in the zoom group
  turns it back. The map never tilts. On a Mac, Ctrl and click is a right click, so the
  map swallows it and the menu does not open. The turn is not in the URL.
- A move the app makes to show a selection is quiet (`requestFit` without `follow`): it
  does not change the "in view" list. Pass `follow` only when the person asked to go
  somewhere (search hit, the app name in the breadcrumb).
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
  row opens the same pop-up with which pipeline and why. A source pill in an Agent's
  answer opens it too.
- Notes are off the screen for now (owner, 2026-11-12): no pins, no layer row. The
  fixture still holds them. Do not bring them back without being asked.
- The selection is a set of sections (`selection` in the Studio store) and may span
  pipelines. Derive pipelines from it with `groupSelection`; do not store a selected
  pipeline. Use `aria-label` on icon-only buttons.
- The Agent's inbox (`panels/agent-inbox.tsx`, items in `panels/agent-inbox-item.tsx`),
  switched off (`INBOX_SHOWN` in `panels/inbox-shown.ts`; tests that decide a proposal
  turn it on). When shown, above the chat: "n proposals waiting", folded until opened, then each proposal on the
  chat's card (Figma section 36, board C `663:30129`): a purple dot, the title, which
  tool and how sure, what confirming writes, then Confirm and Reject. A proposed
  pipeline "Confirm all n" (or "Confirm m" when some sections are already in another
  pipeline, which the card says) and "Reject all"; a proposed end and a candidate claim
  Confirm and Reject. A proposed cut is a line with Show on map. Past twenty, a line says how many more wait, with "Show n more". Read from
  the network, no model; a decided proposal leaves the list at once. A proposed claim
  is also decided in Details (2026-12-18, see the note at the top).
- What the Agent offers takes one of four shapes, by what the press does (Figma section
  36, `663:29079`; requirements `2026-12-06-agent-action-shapes`): a **card**
  (`components/decision-card.tsx`) writes or spends and waits for a person; a **line**
  (`components/found-set.tsx`) changes the view, opens something or brings a card; a
  **notice** (`panels/agent-notice.tsx`) offers nothing, and its one button tries again
  or brings a card; **answer text** never carries a button. Button words: a card's
  first Approve, Propose, Confirm or Search; its quiet second Decline (writes nothing),
  Reject (records a decision) or Not now; a running search Stop; a line's the verb and
  its object. A card may carry one quiet link that only changes the view. The controls
  on every message (Copy the answer, Ask again) take no shape. A new action takes a
  row here before it is built; if it fits no shape, the rule changes first, with the
  owner.

  | Action                                     | Shape       | Buttons                                               | Component           | Figma            |
  | ------------------------------------------ | ----------- | ----------------------------------------------------- | ------------------- | ---------------- |
  | A change: add, make, move, remove          | Card        | Approve · Decline                                     | `agent-change-card` | 28 A `532:23604` |
  | Your typed edit                            | Card        | Approve · Decline                                     | `agent-change-card` | 28 A `532:23604` |
  | A search, before it runs and running       | Card        | Search · Not now; Stop                                | `agent-search-card` | 29 A `543:24166` |
  | A finding from cite                        | Card        | Propose · Decline                                     | `agent-finding`     | 29 B `544:24064` |
  | A proposal from a tool, in the inbox (off) | Card        | Confirm · Reject (Confirm all n · Reject all)         | `agent-inbox-item`  | 36 C `663:30129` |
  | A link inside a card                       | Card's link | Show on map · Open page · Change towns                | `DecisionCardLink`  | 28 A `532:23604` |
  | A proposed cut, in the inbox (off)         | Line        | Show on map                                           | `agent-inbox-item`  | 36 C `663:30129` |
  | Select, filter, colour, move the map       | Line        | Select these n · Show them · Undo                     | `agent-found-set`   | 33 A `615:25832` |
  | Open a thing: a fact's sources, a section  | Line        | Open the sources · Show S-0016                        | `agent-found-set`   | 33 A `615:25832` |
  | A next step; a pipeline lead               | Line        | Search our sources for the owner · Add to Harlow main | `agent-next-step`   | 34 A `640:27698` |
  | The Edit form filled in                    | Line        | Open the Edit window                                  | `agent-edit-offer`  | 36 B `663:29829` |
  | More proposals waiting (inbox, off)        | Line        | Show n more                                           | `agent-inbox`       | 36 C `663:30129` |
  | Cannot, failed, stopped, refused           | Notice      | Try again · Ask again, or one that brings a card      | `agent-notice`      | 28 C `533:23650` |
  | Everything else the Agent says             | Answer text | none                                                  | `agent-statement`   | 28 C `533:23650` |

- The Agent's cards (2026-11-23, Figma sections 28 and 29; plan `2026-11-23-001`). Every
  thing in the chat that waits on a press is one `components/decision-card.tsx` (a dot for
  whose it is: blue the person's, purple the Agent's or a tool's, grey closed; the title;
  who and what the press does; a grey block of what will be written; an outcome line with
  its word; the buttons), at most 560 wide. A change asked in words (`change_offer`) is
  `panels/agent-change-card.tsx`: Approve reads the data again (`readAgain` on the
  data provider, which hands back what it read; a failed read writes nothing), checks the
  card's basis against that read (`data/agent/change-offer.ts`, `staleness`: a section
  that moved since makes it out of date and nothing is sent), then makes it through the
  menu's own writes built from that read (`writeFor`: `change()` or the Edit window's
  save) with the offer's id as the action's key, so a second press or a second tab writes
  once. Outcomes go through `panels/use-outcome-queue.ts`: held while the Agent works,
  sent one at a time, kept when refused. A search (`search_offer`) is
  `panels/agent-search-card.tsx`: only Search spends; Not now and Change towns (words in
  the box) do not. The card is the one place to watch a search (Figma section 32,
  boards A to D): "What cite will be given" (then "was given": Looks for, Section,
  Years, Towns, Not, Where, each with a note on where it came from, `yearsNote`),
  "What cite is doing" (cite's latest three lines, "Show all" for every line; a new
  line rises in, the running one pulses, `motion-safe` only and off in screenshots),
  and once done "What cite did", folded: each step the search sent (kind
  `search_step`, the web's searches one a line under its step). Those steps are never
  shown under the card (`shownOfSearch`), and the Agent's steps above an answer say
  only that the search's steps are on its card. What came of a card is sent back as the action `outcome` and read from
  the thread (`panels/agent-cards.ts`): the same for everyone and after a reload. A press
  is drawn on its card, never as a message. Fixed lines are `panels/agent-notice.tsx`. The
  header reads "Changes nothing until you approve"; the empty chat says what to ask and
  its box writes examples (`components/use-typed-placeholder.ts`, from
  `data/agent/composer-examples.json`, the Agent's file held equal by a test): Tab takes
  one, typing stops them. Stories for the cards run inside `test/studio-story.tsx`'s
  `inStudio` decorator on the invented test network; the grey block's colours are under
  AA on muted (a token question for the owner, marked `a11y: todo`).
- The Agent sets the view (2026-12-06, Figma section 33, `615:25827`; plan
  `2026-12-06-004`; phase 1: the selection and the map). An answer may carry a change
  to the view (`view_change`, `data/agent/answer.ts`): never to the data. It is one
  `components/found-set.tsx` (a line, a second line, up to three stock buttons;
  current, past, undone), made by `panels/agent-found-set.tsx`. Told to ("select",
  "also add", "of these, only", "drop", "zoom to"): made once, when its answer arrives
  in this visit (`fresh` on the cards' context), never for an answer the thread
  already held and never while a window is open (then it waits for a press). Asked:
  "Select these n" under the answer, and nothing moves until it is pressed; pointing
  at the button lights the lines (`pointedIds`). The Agent sends the set a rule found
  across the network and the rule in its code's words; Studio selects only what the
  screen shows (the switch and the filters), counts the rest and offers "Show them",
  which clears only what hides them. Every count and sentence a person reads is made
  in `screens/studio/view-change.ts` (pure), never taken from the Agent. The store
  keeps the view before the change (`chatView`) for the answer's Undo, which puts
  back the selection, the switch, the filters and the map; it is offered until the
  person changes the selection, and does not survive a reload. A chat-made selection
  shows its rule on the map's bar and is not attached to the next question. What was
  made is recorded in the thread as the action `outcome` (`done`, `undone`) with the
  line as its detail, so it reads the same after a reload, as past. With a question
  Studio tells the Agent what the screen shows (`screens/studio/looking.ts`: how many
  are selected and by which rule, the switch, the filters as their chips word them,
  the search), in counts and words, never a section's id or a tracer's name.
  Filtering from the chat (phase 2, R46 to R50): "filter" and "show only" set the
  Filters panel and the switch and never the selection; "clear the filters" turns
  every filter off and leaves the switch. The Agent sends each part of its rule as a
  filter from a closed list (`settings`), or as none. Studio sets them only when every
  part has a filter and those filters, alone, leave exactly the sections the rule
  found (`filtersRefused` in `view-change.ts`): where they differ, nothing is set, the
  line says so and the found set is offered to select. The person's own filters stay;
  a filter paused on Pipelines moves the switch to All. What was set is the filter
  widget while it stands (`panels/agent-filter-widget.tsx`, Figma `121:246`): its
  conditions as sentences (`chat-conditions.ts`, read from the screen's own filters,
  never a copy), each removed with its ×; "+ Add a condition" and "Open in Filters"
  open the filter (`filtersOpen`); "n of total" in the head, a share bar and "n
  sections · km as drawn · all of these" (or what the person's own filters narrow);
  the first value row that leaves out sections whose value is Unknown gets a band
  saying how many, with a switch that keeps them (`keepsUnknown` on the row, `u` as
  the link's seventh part); Undo, and "Select n" for what shows. Every change goes
  through `chatView`, so Undo puts back the view from before the answer. The thread
  keeps the sentence ("Filters set: ... n sections show."), shown as a line once the
  person changes the filters elsewhere. A selection the chat made
  offers "Filter to these" under the same check (`panels/agent-filter-set.tsx`), and so
  does a set the chat was only asked about, beside "Select these n".
  Colouring from the chat (R18, KTD9; `panels/agent-colour.tsx`): "colour the map by
  owner" or "colour the Alder pipeline red" sets `chatColour` in the store, for this
  person only, through `chatView` (Undo puts it back). It is kept in this browser per network
  (`studio.chat-colour`) and comes back after a reload; its Undo does not. Every rule is in
  `chat-colours.ts`: up to six groups get the map's six line colours (Figma
  `121:105`; `PALETTE` in `map/pipeline-style.ts`, not tokens yet); past six, the
  five largest and the rest as one "n more owners" row in the sixth; Unknown keeps
  its own colour, last, its line dotted. A set is drawn in the
  colour asked for (the owner, 2026-12-14): red, green, orange, purple and yellow are
  the state tokens, and blue, slate and their shades are chart-2 to chart-5 (`TOKEN_OF`).
  It is never chart-1, the selection's blue. With no colour named, or a word with no
  token (teal, pink), it is purple, and for such a word a note says why. In the widget
  a set's dots are the map's six line colours (`SET_COLOURS`), the colour it is drawn
  in offered first when it is not one of them. A set may fade
  every other line. While it is on, the chat colour wins over a pipeline's own colour.
  A selected line it coloured keeps its colour inside a selection-blue edge. A set may
  be a pipeline, sections by code or name ("section S-0142", "S-0142 and S-0150"), the
  attached sections or the selection. Off the map, a pipeline's circle in the left list
  takes the chat colour where one colour holds for all its sections
  (`pipelineColours`); sections have no colour mark anywhere off the map. Once made,
  the colouring is a live widget in the chat (C11b, Figma `121:105`): Colour by
  (`widgets/colour-by-widget.tsx`: a tab per fact, Owner, the size fact and First
  seen, each re-colouring at once with no model; the legend; "Label each line with
  its diameter", which puts the size along each line; Undo and Reset, the plain map)
  or Colour a set (`widgets/colour-set-widget.tsx`: the set, its colour dots, Fade,
  Undo and Select n). Their bodies are the contract's blocks, `widgets/blocks/legend-block.tsx`
  and `set-colour-block.tsx`, whose colours are any line colour (`LineColour` in
  `widget-spec.ts`, the Agent's `LineColour`). Every move is the same answer's `chatView`, so Undo goes back
  to the map before the answer; once the view moves on it is its line again. The
  legend (`LegendBlock`, each colour a line as the map draws it) shows in the widget
  and in the map key.
  Reading store from the chat (plan 003, C10a; Figma `122:140`): asked about a section
  as a whole, the Agent sends its card (`widgets/blocks/facts-block.tsx`: each fact with
  its sources at the row's end, Unknown as its word, the Cited, Proposed and Unknown
  count); asked for sections by a fact's value, a table (Section, Diameter, Length).
  `panels/agent-widget.tsx` makes their presses: Show on map moves the map, Select
  selects, Show all selects them all and opens the table, each through the chat's line
  with Undo (Undo leaves the table open); Search for a fact asks for the search card the
  Agent offered (`offer`), as a next step does, and spends nothing.
  Who changed one fact (Figma `128:429`, widget 1): a timeline
  (`widgets/blocks/timeline-block.tsx`), newest first, each change said in the
  reader's own day and time from its `at` ("Today 14:20", `dayAndTime` in
  `data/history.ts`), then what holds now; Show in History opens the section's
  History in the right panel, selects nothing and has no Undo. Changes across the
  network by day, week or month (widget 2) are not built: store's main has no read of
  claims by time.
  Looking from the chat (phase 3, R54 and R55; `panels/agent-look.tsx`): "what am I
  looking at?" is said back as the Agent was told it; "why can't I see S-0142?" names
  the switch and each filter that hides the section, as its chip reads, with "Show
  it", which clears only those (Undo after); "open S-0142", "open the sources for its
  owner", "open the pipeline", "open the filters" open what a click would, once, when
  the answer arrives, and never while a window is open. A thing named in words is
  found here by its code or its name (`lookedAt` in `view-change.ts`); nothing found
  says so. Opening has no Undo, and never opens a window that edits.
  Every widget follows the chat's width, not the window's (the owner, 2026-12-14):
  its frame (`widgets/widget.tsx`) is a named container, `@container/widget`, as
  wide as the chat up to 560 (`max-w-140`, the chat's cards' cap), and its blocks
  change with `@md/widget:` and `@lg/widget:` rules, never `md:`. Charts are drawn
  at their measured width (`widgets/use-width.ts`, a ResizeObserver; 320 where
  nothing measures): the area chart draws as wide as it shows and says a year only
  where 32 px of room is free (`labelled`); bars across grow longer and their names
  wider; upright bars spread across, and from 448 ten fit before the rest fold
  (`mostBars`); the donut's legend stands beside it; facts get a wider label column
  and the legend two columns. Each chart block has a Narrow and a Wide story
  (`test/widget-width.tsx`) whose play checks the drawn width.
  The working line (plan 003, C4; Figma `127:244`): while the Agent works the
  thread ends with one line in the Agent's purple, "esc to cancel" after it:
  Thinking ("Still thinking" from 8 s), Planning n steps, a tool's words and
  icon (`widgets/tool-words.ts`, the one place a tool is worded), Reading the
  result (only once it has lasted 400 ms), or the step's own words. The steps
  come from the graph's custom stream while the loop runs (`useChannelEffect`
  in `use-agent.ts`; the Agent's `src/agent/progress.py`), so the line follows
  each tool; they are not saved. More than one tool at once shows the plan
  above it, ticking off, and each tool that ended leaves its line (done, or
  failed with "Nothing was changed"). A question stopped before its answer
  reads "Stopped before an answer" with Go on (asks it again); a card that
  waits for a press ends the thread with a still "Waiting for you", no Esc.
  Rules in `widgets/working-words.ts` and `panels/use-working-line.ts`.
  The Agent finds sections by a fact's value as the row shows it now (phase 4): its
  reading of "what holds now" is held equal to `src/data/facts.ts` by the cases in
  `agent/contract/fact-cases.json` (`facts.cases.test.ts`); change both together.
- Asking (`src/data/question.ts`): a question carries the words, each attached thing by
  kind and store id (or its section and attribute when the data has no id), the edition
  in force and the network's key (`networkKey`: "gas", never its title, which the Agent
  would read store by); `buildQuestion` makes it, and nothing else leaves the
  screen. On store's data the Agent service (`studio/agent`) answers it through this
  app's `/agent` path (`src/data/agent/`, `panels/agent-conversation.tsx`): one shared
  thread, kept by the service, shown again after a reload, with Stop, "Start fresh" (the
  action `fresh_start`: the messages go, what cite found stays, so Propose and steering
  still work) and "Clear chat" (asks first: it clears the chat for everyone). A message sent
  while the Agent answers waits, with what was attached, and goes when it finishes
  (`panels/send-when-free.tsx`; one at a time, a second stays in the box; Clear chat puts
  it back in the box). A key or token in the words is replaced before any question
  leaves the browser (`data/agent/secrets.ts`, the Agent's `contract/secret-patterns.json`,
  held equal by a test). From 12 turns
  a quiet line suggests starting fresh; no colour, since the Agent reads no earlier turn.
  Only an answer the service checked is shown. Its contract is
  `agent/contract/`, whose examples the tests read. An answer is shown as Figma
  section 13 (`260:10851`) has it, each kind of thing in its own look
  (`panels/agent-steps.tsx`, `agent-statement.tsx`, `agent-sources.tsx`): what the
  Agent read is a chain of thought above it (open while it works, from the graph's
  `steps` state; folded after, "Read 4 things in store"); what a statement rests on is a
  neutral source pill that opens the claim, its state said in the sentence; a section
  the sentence names is a link in the text; a worked-out fact or a lead carries a grey
  prefix ("Inferred", with what it means on hover; "Lead, not in store") and is never
  shown as a claim; "Used n
  sources" ends it. What cite found is a finding card (`panels/agent-finding.tsx`, Figma
  section 29 board B, without the page image: cite reads text only), on the DecisionCard
  like every card: the value as the title, the page's words, the source, How sure (cite's
  confidence from 0 to 1 and how many of its checks passed, then Passed and Missing), Goes
  to (an owner goes to the section's pipeline; "This section only" keeps it on the
  section), why it is in doubt, Open page, Propose and Decline. A lead (below cite's
  cut-off, or its reviewer not sure) is shown with its link and has no Propose. Propose sends the action `{kind: "propose", finding}` and is
  the only way a finding reaches store (as a candidate); Decline is recorded in the thread
  and writes nothing. An Unknown line and a lead naming a pipeline end with a next step
  (`panels/agent-next-step.tsx`, Figma section 34): stock buttons in the Agent's words, not a
  card. A pipeline lead is a block of its own, as board A draws it: "May be part of
  <pipeline>. A lead, not a fact.", why in grey (`note`), then Add and Show; the Agent
  words it, also when the model told the lead in its own sentence. Search and Add send the action `{kind: "way", offer}` and the Agent answers with
  the search card or the change card, drawn under the line with no message of the
  person's; Show selects the section, Set opens Edit on it. A pressed line keeps its
  words and loses its buttons (`waysTakenIn`). The search card's Network row says what
  cite is told the line carries (`line_type`). While cite searches, the search card follows it (cite's steps, Stop);
  after a proposal Studio reads store
  again (`reload` in `studio-data.tsx`). About several attached sections it is grouped under each; the rest
  are listed to open. A fixed line (a question back, a refusal, a failure) stands alone. On the sample nothing answers: a
  sent question stays in the thread (`sentQuestions`) with the line "The Agent cannot
  answer yet". Tests always run on the sample (`vite.config.ts`). An answer in the data is
  `statements`, each with the claims, sources or proposals it rests on (`refs`); a
  statement with none says store does not say. A reference opens what it names. The
  answer contract (only what store holds, every statement referenced, no writes) is in
  the plan; the service is later work.
- Help (`src/screens/studio/help/`): a tour that starts by itself on a first visit
  (remembered in the browser as `studio.tour-seen`) and a Help dialog. The Help button
  is a menu (the owner, 2026-11-13): "Take the tour", "Ask the Agent" (opens the Agent
  with the cursor in the message box) and "Help topics" (the dialog). Both read their
  words from `help/steps.ts`; never write the same text twice. What a word means (the
  dialog's Words list) is `src/data/help-words.json`, the Agent's file, held equal by a
  test: the Agent answers "what is a section" with the same meaning. Change both copies. An area is found by its
  `data-tour` name; a step that needs a panel open says so with `needs`. A feature that lands gets a step there and a `data-tour` name on
  its area; a step covers only what works. `help.test.tsx` fails when a step's area
  is gone, so run it after moving things. Tests run with the tour seen
  (`src/test/setup.ts`); README screenshots are taken with `studio.tour-seen` set.
- Hide what does not work (the owner, 2026-11-13). The top bar holds the app name,
  the breadcrumb, Settings, Help and, on store's data, who is using Studio; the menu, Undo, Redo, Export and "Review changes"
  are in Figma but hidden until the feature behind each exists. Do not wire them to
  invented behaviour. The "Scanned map" eye and the draw tools other than Select and
  Lasso are hidden the same way. The right-click menu does not open when it has
  nothing to offer.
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
  section "2/3 cited" (required claims, by the rule in Settings), a group in no
  pipeline "2 sections". No Unknown count on a section row; Unknown is a word on a
  claim.

**Code**

- React 19: `ref` is a prop (no `forwardRef`), `use()` over `useContext`.
- Prefer composition to boolean props; see `composition-patterns`.
- Named exports. One component per file. Files in kebab-case.
- Words come from `controlplane/glossary.md` in the workspace. Section, segment, edge
  and pipeline are not interchangeable. Check before a term reaches the UI or a type.
  Types and the interface both use the glossary word (`Claim`, `Citation`, `Section`):
  the interface says "claim", never "fact" (the owner, 2026-11-13). "Pipeline" as a
  group of sections, "edition", "proposal" and "Unknown" are Studio's words and
  are not in the glossary yet.
- **A network has its own words** (line-age/studio, plan `2026-11-29-002`): its name, its
  word for a line as a whole (natural gas: pipeline; electricity: line) and its size
  fact (Diameter in inches; Voltage in kV). They are written in one file,
  `src/data/network-words.ts`, and nowhere else: a text that names one takes it from
  there. In a component, `const w = useWords()` (`screens/studio/words-context.ts`) and
  `` `Move to a ${w.line}` ``; outside React, the function takes the words or the
  network (`wordsOf(network)`). A sentence is written once with the word put in, never
  once per network. Do not keep "the current words" in a module variable. Names in
  code stay (`pipelineId`, `PipelineRow`, `scope: "pipelines"`, `diameters`, the
  address keys). `network-words.guard.test.ts` fails on a text that writes "pipeline"
  or "diameter" out (`node scripts/network-words-scan.mjs` lists them); a name in
  code that only reads like one says why on its line (`// words: a key`). Text sent
  to the Agent (`src/data/question.ts`, `session-context.ts`) and the Agent's example
  questions stay natural gas's: the Agent is not taught another network yet. A new
  network needs an entry in that file, its facts in `attribute-rules.json` (both
  copies) and its data; no screen changes.
- **One network is on screen** (Figma section 31). The top bar's select names it and
  switches (`NetworkSelect` in `top-bar.tsx`; `switchTo` in `studio-screen.tsx`). The
  data provider is keyed by the network, so a switch starts clean; the store's
  `resetForNetwork` clears the view; the address carries `net` unless it is the
  network the screen opens on. Which networks are offered: the sample's files
  (`sampleNetworks`), or on store those that answer one row (`storeNetworks`); both in
  `src/data/load-network.ts`. On the sample an edit is kept across a switch until
  the page is read again.

**Data and privacy**

- Sample data is invented. No real section, company, source, map, sheet or person name,
  no hostnames, cluster names or environment settings. This code may become public.
- No credentials in the repo. No `.env` committed. The Mapbox token goes in `.env.local`.
- A fixture with real names goes in `public/fixtures/local/` (ignored) and is selected
  with `VITE_FIXTURE_URL`. Only `sample.json` is committed, and it is invented.
- Data read from store is real. It stays on the machine: never in a test, a fixture, a
  screenshot or a commit. Screenshots for the README are taken on the sample.

**Writing**

- No em-dashes or en-dashes as separators. Use a colon, a semicolon or a new sentence.
- Buttons say what happens, in sentence case: Confirm, Reject, Find a source.
