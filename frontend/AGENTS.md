# AGENTS.md: Lineage Studio frontend

> **The redesign is in** (line-age/studio#88, merged 2026-12-13). Its Figma file,
> `JKCKbCn6zXgauIJMBfSC4I`, is the only design file. Read
> `src/screens/studio/AGENTS.md` before any work on the screen.
>
> - The palette is Lineage's own (2026-12-13): the logo's electric blue, moved off
>   Mapbox's `#4264fb`, to `#2463df`, a slate ramp leaning to it, and radii 4, 6, 8, 12, 16. No colour or radius is taken from another product.
> - The whole interface is drawn 10% larger than the design (the owner, 2026-12-14):
>   `--ui-scale` in `src/index.css` zooms the page, Storybook included. A height that
>   fills the window is `h-window`, never `h-svh`, which the zoom would make too tall.

The web app for reviewing traced pipelines: a map desk where a person checks sections,
attaches cited claims and decides on what the AI proposes. This directory is the React
app: the theme exported from Figma and one screen, **Studio**, on invented fixture data
or, with `VITE_DATA_SOURCE=store`, on a Lineage store. More screens will follow; each gets its own directory under `src/screens/`.

The repo `README.md` one level up shows Studio with screenshots; keep those current when
the screen changes visibly.

The workspace `AGENTS.md` two levels up holds the project-wide rules. This file wins for anything inside this directory.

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
- **A new component comes with its entry in `figma/parts.json`**, which pairs it with its
  Figma part or says why it has none (`figma-parts.guard.test.ts`; the `lineage-figma`
  skill). Never write a Figma node id anywhere else.
- **A new component comes with its tests, in the same change.** One with states a
  person can see (anything in `src/components/`, and a panel part that takes props:
  a control, a row, a chip) gets `*.stories.tsx` beside it: one Storybook entry per
  component, titled by its group (`Buttons/…`, `Studio/List/…`;
  docs/design-system.md, "In code"); one story per state, named for the state; a play function on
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
  side by side on every pull request): `check` (everything in `pnpm check`: unit and RTL
  tests, every story's play function and accessibility; its parts run side
  by side as `frontend-check: ...`), `storybook` (it builds on its
  own) and `e2e`. There is no screenshot comparison and no approved screenshots in
  the repo (the owner, 2026-12-12): a visible change is checked by its stories' play
  functions and axe, and by looking at it in Storybook.
  - **User flows** (`e2e/`, Playwright, `pnpm test:e2e`): the built app on the
    sample, no store and no map token. Only flows a person cannot do without
    (open Studio, the list's choice and its link, a filter and its chip, a cell's
    edit shown in Details); everything else is a story or an RTL test. A flow that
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

- Two guards read the code and these guides: every `eslint-disable` says why on its line
  (`src/test/escape-hatches.guard.test.ts`), and a guide states its rules plainly, with no
  shouted capitals (`src/test/guides.guard.test.ts`).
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
| `pnpm figma:report`                 | Where Figma is behind the app, by part. Never fails                |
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
| Sketching a feature; building from the design; a token or naming rule    | `lineage-figma`          |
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
- For a part that is built, the app is right and Figma is corrected; Figma leads only for
  what is not built yet. Read the `lineage-figma` skill before sketching or building from it.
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
- Data comes from a fixture or from store, chosen by `VITE_DATA_SOURCE`, and only through
  `loadNetwork()`. One never stands in for the other when it fails. The app reaches store
  at its own `/store` path, and nothing in the browser holds a token: on store's data a
  person signs in with GitHub through the gate (plan `2026-11-21-003`), which adds their
  token on the way. Locally (`VITE_AUTH=local`) the dev server and nginx send `STORE_TOKEN`, which
  `frontend/scripts/local-token.sh` makes for "Local developer", who reads and decides. Only that
  build's image gets the nginx config that adds it (`nginx.local.conf.template`); any other
  image serves the files alone and leaves `/store` and `/agent` to the gate. No token,
  and no name starting with `VITE_` that holds one, ever goes in the code or the bundle.
- There is no Settings: nothing a person sets may change what others see
  (`top-bar.tsx`). A section is drawn solid, or dotted while a fact it needs is Unknown.
- The year of an edition is when a map first shows a line ("First seen"). It is never a
  build date.
- An edition is one year's printing of the source map. No edition is in force: there
  is no select, and the list and the map show the whole network, a section a later map
  no longer shows among them (its Last seen says so). Done means sufficient data and
  in a pipeline.
- Notes are off the screen for now (owner, 2026-11-12): no pins, no layer row. The
  fixture still holds them. Do not bring them back without being asked.
- The selection is a set of sections (`selection` in the Studio store) and may span
  pipelines. Derive its pipelines from it with `groupSelection`; do not store them. The
  one pipeline open in Details is `selectedPipelineId`. Use `aria-label` on icon-only buttons.
- Hide what does not work (the owner, 2026-11-13). The top bar holds the app name,
  the breadcrumb, Help and, on store's data, who is using Studio; the menu, Undo, Redo, Export and "Review changes"
  are hidden until the feature behind each exists. Do not wire them to
  invented behaviour. The "Scanned map" eye and the draw tools other than Select and
  Lasso are hidden the same way.

**Where the rest of the rules are**

The rules for one part of the app live beside it. Read the file before changing that
part (a tool that reads nested `AGENTS.md` or `CLAUDE.md` files loads it by itself):

| Working on                                                                       | Read                                |
| -------------------------------------------------------------------------------- | ----------------------------------- |
| `src/data/`: store's shapes, light loading, writes, facts, evidence, status      | `src/data/AGENTS.md`                |
| Signing in and the account menu                                                  | `src/screens/sign-in/AGENTS.md`     |
| The Studio screen: left list, selection, Details, History, table, filters, edits | `src/screens/studio/AGENTS.md`      |
| The map                                                                          | `src/screens/studio/map/AGENTS.md`  |
| Help and the tour                                                                | `src/screens/studio/help/AGENTS.md` |
| The Agent's chat: `panels/agent-*`, `widgets/`, `src/data/agent/`, `question.ts` | `docs/agent-chat.md`                |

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
- **One network is on screen**. The top bar's select names it and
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
