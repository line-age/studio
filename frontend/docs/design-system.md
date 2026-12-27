# Lineage Studio design system: where things go, how they look

The one home for two questions any person or agent asks before drawing or building a
part of Studio: **where does this go** (in Figma, in code, in the docs) and **how
does it look and read** (colour, type, space, motion, words). Other files link here;
they do not repeat it.

- Figma file facts (the one file, how to sketch in it, the pairing list, tokens, names) are in the
  `lineage-figma` skill (`.agents/skills/lineage-figma/SKILL.md`).
- How to test and write code is in `AGENTS.md` in this directory.
- Product words (section, segment, pipeline, claim) are in `controlplane/glossary.md`.

For a part that is built, the app is right: if Figma or this file disagrees with it, they
are corrected. Figma leads only for what is not built yet. If this file and a person's
decision disagree, the decision wins and this file is corrected in the same piece of work.

## Principles

Studio follows Figma's seven UI design principles
(figma.com/resource-library/ui-design-principles). Each has a meaning here, a
rule or check that holds it, and what is still open. Review a change against
them; a finding names the principle it breaks.

| Principle                                                | In Studio                                                                                                                                                                      | Held by                                                                                                                                                            | Open (2026-12-11)                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **Hierarchy**: the important thing reads first           | The map leads; in a panel the title, then the value, then its source. One main action per window. What needs a person shows at a glance                                        | Type scale (`type-ui-*`), one `primary` button per place, state words                                                                                              | None: a pipeline row says "4/6 done" again (4.2)                                           |
| **Progressive disclosure**: show what this step needs    | Filters are a second level; a fact's sources open in its row in Details; cite's steps fold under "Show all"; nothing opens under a list row                                    | Details' folding groups, folded sections in the Agent, the table's filter                                                                                          | None: a fact row lights up only with `onOpen` (2.5), a tree row always toggles             |
| **Consistency**: the same thing looks and works the same | One component per meaning, the same menu in the list and on the map, one wording per situation                                                                                 | This guide, the library, `design-rules.guard.test.ts`, `network-words.guard.test.ts`, `empty-words.guard.test.ts`, every part has stories                          | Figma brought level with code                                                              |
| **Contrast**: strong only where it matters               | Primary for the one action, destructive red only for removing, state colours always with their word, everything else quiet                                                     | Colour roles above; `contrast.guard.test.ts` (control edges and ring at 3:1); axe on the selected rows, with state words, and menu-target row stories              | None                                                                                       |
| **Accessibility**: WCAG 2.2 AA                           | Every action by keyboard (Shift+F10 opens a row's menu; a ⋮ on hover and focus shows it is there), focus always visible, names on icon buttons, text at AA, works at 200% zoom | axe on every story (`a11y: "error"`), RTL tests by role and name; both lists are trees, one `Disclosure` chevron; `icon-buttons.guard.test.ts`; `e2e/zoom.spec.ts` | The contrast tokens (decided: darken to 3:1)                                               |
| **Proximity**: what belongs together stays together      | A section's facts under it; a fact's sources in its window; a field's rule under the field                                                                                     | Panel and window layouts                                                                                                                                           | A pipeline's own facts open in the left list, a section's on the right: one place for both |
| **Alignment**: a grid, shared edges                      | 4 px spacing scale, fixed control heights and layout widths, labels in one column in a window                                                                                  | Scale tokens; stories that measure edges (EditModal: Edges, Invalid, Long Summary)                                                                                 | Figma's frames bound to the scale everywhere                                               |

How each is improved: a finding goes into the plan with its principle; a fix
comes with a failing test or a story that measures it (as the Agent title and
the edit window's error now do); a rule that can be checked by a machine gets
a check, like the colour, shadow and italic one.

## Where things go

### In Figma

One file, named in the skill. Its pages go from the smallest pieces to whole screens.

| What                                                    | Page                                                                  |
| ------------------------------------------------------- | --------------------------------------------------------------------- |
| A colour, size, radius, shadow, text style, motion time | Foundations, from a variable (`Color`, `Scale`) or a style (`text/*`) |
| An icon                                                 | Icons                                                                 |
| The regions of the app and their sizes                  | Layout                                                                |
| A component the app has                                 | Components                                                            |
| A component the app does not have yet                   | On its sketch, with the word "New"; it moves to Components once built |
| A sketch (an idea, a proposal, options to choose from)  | A section of its own on Screens                                       |

Being changed (2026-12-27): Foundations is split into Palette and Tokens, form controls
get a page of their own, Screens will hold only the app as it is, sketches move to a
Features page and finished ones to Archive. This table changes with the file, not before.

A sketch section always has, in this order:

1. **A card** first (top left): its state (open, building, built with the pull request,
   turned down with the reason) and date, what the sketch decides, in short numbered
   rules, the owner's words quoted with their date, and what it does not decide.
2. **Boards lettered A, B, C**: one board per question (states of one part, a flow,
   the full screen). Each board has a one-line title saying what it shows.
3. **Captions** under each frame: the state's name and, where code is ahead or
   behind, one line saying so.

Name the section `Sketch: ` and the feature in plain words (`Sketch: group by any fact`).
Its state lives on its card, nowhere else.

Rules for every frame in Figma:

- Built from library instances. Never detach an instance to change it; add the state
  to the component instead.
- Every fill, stroke, text, radius and gap bound to a variable or style. No raw hex,
  no unstyled text.
- Auto layout wherever the code uses flex or grid.
- Invented data only: no real section, company, source, map, sheet or person.
- These hold for a sketch as for a screen. A part the app does not have yet may be drawn
  by hand on the sketch, from variables and text styles, with the word "New" beside it.

### In code (`studio/frontend`)

| What                           | Where                                                                  | With                                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| A shadcn control               | `src/components/ui/<name>.tsx`, added by the CLI                       | `<name>.stories.tsx`, titled by what it does: `Buttons/<Name>`                                           |
| A part any screen can use      | `src/components/<name>.tsx`, one per file                              | Stories titled the same way: `Forms/<Name>`; JSDoc naming its Figma part; an entry in `figma/parts.json` |
| An icon                        | `src/components/icons/icon.tsx`, path data from Figma's Icons page     | The icon stories                                                                                         |
| A part only one screen uses    | `src/screens/<screen>/<area>/`                                         | Stories titled `Studio/<Area>/<Name>` when it takes props; else an RTL test                              |
| A screen's behaviour with data | `src/screens/<screen>/*.test.tsx`                                      | React Testing Library on the sample                                                                      |
| A flow across panels           | `e2e/`                                                                 | Playwright, on the built app and the sample                                                              |
| A new token                    | Figma first, then `tokens/figma-tokens.json`, then `pnpm tokens:build` | Never by hand in `src/styles/tokens.css`                                                                 |
| Invented data                  | `public/fixtures/` (the app), `src/test/` (tests)                      | Never store's data                                                                                       |

The Storybook sidebar has two kinds of group. A shared part is grouped by what it does:
Foundations, Buttons, Forms, Menus and pop-ups, Labels, Feedback, Layout. A part one
screen owns is grouped by where it sits: Sign in, or Studio and then Top bar, List, Map,
Table, Details, Agent, Help. One component is one entry, and its kinds and states are the
stories under it; "All buttons" shows every kind of button side by side. A part no screen
uses is deleted with its stories, unless the redesign file draws it. A Figma component's
name is its React component's name; its variant properties are the component's props.

### In the docs

| What                                                                 | Where                                                                   |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| What a person sits down to do, step by step, and which test walks it | `docs/review-scenarios.md`                                              |
| What the Studio Agent is asked and how it did                        | workspace `research/agent-scenarios.md` (private)                       |
| Requirements for a feature (the why, the owner's decisions)          | workspace `docs/brainstorms/YYYY-MM-DD-<topic>-requirements.md` (local) |
| A plan (phases, steps, findings)                                     | workspace `docs/plans/YYYY-MM-DD-NNN-<type>-<topic>-plan.md` (local)    |
| A sketch's state (open, building, built, turned down)                | its card in Figma                                                       |

## How things look

The values live in the tokens; this says which to use when. Use a token by its
Tailwind name (`bg-primary`, `type-ui-sm`, `rounded-md`). If no token fits, the token
is missing in Figma: say so, do not add a one-off.

### Colour

| Role      | Tokens                                                                                                  | Use for                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Surface   | `background`, `card`, `popover`, `muted`, `sidebar`                                                     | Page, panels, cards, popups, quiet blocks                                                  |
| Text      | `foreground`, `strong-foreground`, `muted-foreground`, `disabled-foreground`                            | Body, emphasis, secondary lines, disabled                                                  |
| Action    | `primary` (+ `-hover`, `-pressed`, `-subtle`), `secondary`, `destructive`, `link`                       | The one main action in a place; other actions; deleting or removing; links                 |
| Selection | `selected`, `selected-hover`, `primary-subtle`                                                          | A selected row; the active rail item and tool                                              |
| Lines     | `border`, `border-subtle`, `input`, `input-focus`, `ring`                                               | Dividers, field edges, focus                                                               |
| Top bar   | `topbar`, `topbar-foreground`, `topbar-hover`, `topbar-pressed`                                         | The dark top bar only                                                                      |
| State     | `state-ai`, `state-cited`, `state-unknown`, `state-rejected`, `state-note` (+ `-foreground`, `-subtle`) | What a fact or proposal is: always with its word                                           |
| Map       | `map-*`                                                                                                 | Lines, proposed lines, selection, pins on the map. Provisional: not yet tested over a scan |
| Overlay   | `overlay`                                                                                               | Behind the tour and dialogs                                                                |
| Presence  | `presence-1`, `presence-2`                                                                              | The invented people's pointers on the sign-in page's picture only; they mean nothing else  |

Rules:

- A state colour never stands alone: purple comes with "Proposed" or "AI", green with
  "Cited", orange with "Unknown", red with "Rejected", yellow with "Note".
- Unknown has one mark: the orange word with a dotted underline, and a dotted line on
  the map. Never a grey value, a blank, a dash or an italic placeholder.
- Blue is the person's (their selection, their change: the dot after a field changed
  in a modal is `primary`); purple is the Agent's or a tool's.
- Dashed on the map means proposed, and only that: the basemap's state boundaries,
  dashed in Mapbox's style, are drawn solid and lighter (`map-basemap.ts`). Faint red
  (`map-removed` at half strength) means Pick will remove it; faint grey is the rest of
  the network, outside what the left list chose or dimmed by the chat. Heavy and thin say whether a section is in a pipeline.
- One light theme. No dark mode, no `dark:` classes.
- Text and the controls that matter meet WCAG AA contrast. A control's edge (`input`)
  and the focus ring (`ring`) are 3:1 on every surface (`contrast.guard.test.ts`).
  Dividers (`border`) are not controls and stay light. On a row's fill (`selected`, a
  menu's target on `accent`) muted words turn `strong-foreground`, so they stay at 4.5:1.
  The selected fill is a light blue tint (`blue/selected`, `#f0f4fe`), so state words
  keep 4.5:1 on it (Cited 4.61, Unknown 5.05); the ticked box, not the fill, says a row
  is selected.

### Type

`type-ui-*` utilities only, never a size class with a weight class. Inter for words,
JetBrains Mono (`type-ui-mono-*`) for codes, ids and numbers read as data.

| Style                            | Use for                             |
| -------------------------------- | ----------------------------------- |
| `type-ui-sm` (14/20)             | Body text, controls, rows           |
| `type-ui-sm-medium`, `-semibold` | Titles of panels, cards and dialogs |
| `type-ui-xs` (12/16)             | Row meta, captions, hints           |
| `type-ui-2xs` (11/16)            | Rail labels, badges, map key        |
| `type-ui-mono-*`                 | Section codes, counts in tables     |

Sentence case everywhere: titles, buttons, menu items, labels.

### Space, size, radius, depth

- Spacing from the `spacing/*` scale (2 to 24 px). Panel content is usually inset
  12 px (`px-3`).
- Controls are 24, 28, 32 or 36 high (`h-control-xs` to `h-control-lg`); 32 is the
  default. Icons are 16 (`size-icon`).
- Layout sizes are tokens: top bar 40 high, map bar 36, left list 264 wide, right panel
  320, Agent chat 420.
- When the window has no room for the rail, both side panels and a 400 px map (under
  1125 px, as at 200% zoom), one side panel shows at a time: the one asked for last.
  A new selection brings the Selection in front; a rail item brings its panel in front,
  and the same item again puts it back behind.
- Radius follows shadcn base-nova for each control. Our parts use the same scale:
  `rounded-sm` (4) and `rounded-md` (6) for small marks and controls, `rounded-lg` (8)
  and `rounded-xl` (12) for cards and popups, `rounded-full` for pills and dots.
- Depth: `shadow-panel` for floating panels, `shadow-float` for whatever opens over the screen,
  `shadow-map-control` on the map, `shadow-focus-ring` for focus. Nothing else casts
  a shadow: menus, popovers and the hover card share `popup-box.ts`, shadcn's
  included; a chart's tip keeps the lighter `shadow-popover`.
- Long text is cut with an ellipsis only where the whole value can still be read (a
  tooltip, the hover card, the right panel).
- A fact's period is never cut, and never cuts its value to make room: when the two
  do not fit on one line, the period goes under the value and the row grows
  (`AttributeRow`; measured at the left list's 300 px).

### Fields

Every control a person types in or picks from is one box, defined once in
`components/ui/field-box.ts`. No part writes its own.

| State           | Look                                                             |
| --------------- | ---------------------------------------------------------------- |
| Rest            | `input` fill, no edge, `rounded-lg`, `type-label` in strong text |
| Pointed at      | A `border` edge. Only on what can be pressed or typed in         |
| Focused or open | White fill, blue `ring` edge. No halo                            |
| Cannot be saved | White fill, `destructive` edge, and why under the field          |
| Disabled        | Half strength                                                    |

- 24 high in the right panel, the table, filters and menus (`control-xs`); 28 in
  the colour picker (`control-sm`).
- A fact's row and the field it turns into are the same size, with the value in the
  same place, so nothing moves when Edit is pressed.
- A box for finding something is `SearchBox`: the magnifier, the words and, where it
  can be put away, a ×. The list, the table, every picker and the map use the same one.
- A date leads with the calendar icon; a select ends with a chevron. A number has no
  stepper arrows.

### Keyboard focus

One ring: `focus-visible:ring-2 focus-visible:ring-ring`, always at full strength (at half
it is 2:1 on white, and WCAG asks for 3:1). On a blue control it stands 2 px off
(`ring-offset-2`), or it would only look larger. Where the edge would cut it, as in a table
cell or a fold, it is drawn inside (`ring-inset`). A field shows focus by its blue edge
instead.

### Pop-ups and pickers

- Every surface that opens over the screen (menu, select, picker, popover, hover card) is
  one box, `components/ui/popup-box.ts`: white, `rounded-xl`, `shadow-float`, a
  `border-subtle` edge. No part writes its own; it sets a width and its padding.
- A picker is a `SearchBox` over a list of `PickItem`, the size of a menu's item. Down goes
  from the box into the list, Up goes back, Home and End jump, typing goes on in the box,
  and Enter in the box picks when one choice is left (`lib/pick-keys.ts`). A search that
  finds nothing says so (`EmptyState`).

### Taking something off

One ×, `RemoveButton`: 16 inside a chip or a field, 20 at the end of a row, always pressed
on 24 x 24 (WCAG 2.2, target size). Its name says what it takes off.

### Toasts

A light card like the popovers: white, `border` edge, `rounded-xl`, `shadow-float`. The
mark sits in a small tinted disc (green check for done, red warning for failed) and the
one action is a small outlined button. When to show one is in `components/toast.tsx`.

### Motion

- Hover and pressed: a colour fade of 100 ms, ease out. It is the default of every button
  and link and of every `transition-*` class (`src/index.css`); a part writes a duration
  only when it differs. Name what changes (`transition-colors`), never `transition-all`.
- A button has three fills a person can tell apart: at rest, pointed at, pressed. On a
  white ground that is `hover`, then `secondary-hover`; on a filled one `secondary-hover`,
  then `secondary-pressed`; one that is on goes to `selected-hover` when pointed at
  (`button-states.guard.test.ts` compares the colours, since two tokens can hold one).
- Only what a press acts on reacts to the pointer: a row that opens nothing does not
  light up (`AttributeRow` takes `onOpen`, never `onClick`; a tree row always toggles).
- Something arriving (a card, a line in the chat, a popup): 150 to 200 ms, ease out,
  moving at most 8 px. A pop-up grows out of what opened it and leaves in 100 ms; what
  opens beside a map tile grows out of the tile and a bar over the map comes down from its
  edge (`MAP_ARRIVE`, `MAP_BAR_ARRIVE`). Going from one tooltip to the next, the next is
  simply there. A tab's content only fades in, and a new filter row comes down 4 px.
- The section hover card shows after 150 ms, and so does a chart's tip in an Agent
  widget (a 100 ms fade).
- An Agent widget: it arrives once (the frame rises 6 px, rows 30
  ms apart, six at most, bars grow 200 ms, the foot last); pointing at a bar or a
  donut part steps the others back (100 ms) and the part grows about 3 px; Chart |
  Table slides its thumb, fades the new view in and glides the frame to its height
  (150 ms, `widgets/use-switch-glide.ts`). Drawn again with the same data, nothing
  moves.
- Something shown or hidden in place (a group in Details, a fact's claims) grows and
  shrinks to its height over 200 ms (`Unfold`), its chevron turning
  with it (`Chevron`, never two icons swapped); the table drawer slides in and out in the
  same 200 ms by a transform, so drawing its rows does not stall it and the map is laid
  out once; a row that turns into
  a field glides to its new height in 150 ms and Save and Cancel fade in.
- Durations are 100, 150 or 200 ms and nothing else. Three exceptions: the LoadBar
  (fills over 700 ms, fades out over 300 ms), the Agent's sparkle while it works
  (below) and the sign-in page's decoration behind its card (a network line fades in
  and turns from new to old over 1400 ms, `transition-growth`; a pointer hovers on a 7
  or 8 s round). The design-rules guard checks this.
- The app mark (`AppMark`; logo canvas, boards A, H and I) is the app's own drawing: the
  top bar, signing in and the browser tab. It moves only while the network is read or a
  person signs in.
- The Agent's icon is the twin sparkle (`AgentIcon`).
  It twinkles while the Agent works, comes into view once in the empty chat, is still while
  it waits for a person, and moves once when its button is pointed at. Under reduced motion
  both stay still.
- Under reduced motion every movement becomes a plain fade (`motion-reduce:`; whatever
  uses `animate-in` or `animate-out` gets it from `src/index.css`).
- In Figma prototypes a plain dissolve; Smart Animate only for the LoadBar.

### Switches

The words first, the switch after them at the right edge, one to a row
(the owner, 2026-12-26). The whole row is the label, so a press on the words turns it.

### Icons

Our own set only (Figma Icons page; `icon.tsx`). Nothing of Mapbox's or any other
product's icons, fonts or artwork. A control the shadcn CLI adds comes with lucide icons:
swap them for ours (the design-rules guard fails the import). An icon-only button always has a spoken name
(`aria-label`, or sr-only words); the icon-buttons guard checks every `size="icon…"`.

### Words

- Use the glossary's words exactly; network words (pipeline or line, Diameter or
  Voltage) come from `src/data/network-words.ts`, never written in a part.
- Nothing a person reads names store or another internal service.
- A failed save reads "Couldn't save. Nothing was changed." and then why, in plain
  words.
- An empty place says one of three sentences, from `src/components/empty-words.ts`
  through `EmptyState`: no matches, "Nothing matches
  “zz”." (what was typed); nothing yet, "No sections yet." and then how to add one;
  not offered, "Not editable yet." Never a blank, never a new wording.
- A window's main button says what pressing it does: the verb alone for one thing
  ("Move", "Save", or with where: "Remove from pipeline"), the verb and how many for
  more ("Move 3 sections"). An editing window says Save, never Save changes: its
  footer already says what changed.
- Menu items carry no dots ("Edit pipeline", not "Edit pipeline...").
- "Remove from the pipeline", never "take out".
- The AI proposes; a person approves, confirms or rejects. Nothing the Agent offers
  writes before a press.

## Keeping it consistent

- A change to a part changes its code and its stories in one pull request. That pull
  request never waits for Figma. Once it has merged, the same piece of work brings the
  Figma component level (all variants) and marks the sketch built; the steps are in the
  skill, "After a change is merged".
- A new state is a story in code and a variant of the component in Figma, never drawn on
  one screen only.
- `src/test/every-component-has-stories.test.ts` fails a part without stories.
- `src/test/design-rules.guard.test.ts` fails a raw palette or hex colour, a stock
  shadow, or `italic`, with its file and line. A line it allows says why there.
