# Lineage Studio design system: where things go, how they look

The one home for two questions any person or agent asks before drawing or building a
part of Studio: **where does this go** (in code, in Storybook, in the docs) and **how
does it look and read** (colour, type, space, motion, words). Other files link here;
they do not repeat it.

- How to test and write code is in `AGENTS.md` in this directory.
- Product words (section, segment, pipeline, claim) are in `controlplane/glossary.md`.

**Storybook is the source of truth for how Studio looks.** Before building, changing or
sketching a part, look it up there (`pnpm storybook`; `AGENTS.md`, "Storybook for agents"):
its name, its props, every state. If a drawing or this file disagrees with a story, the
story is right. A state that has no story is a gap: add the story.

New ideas are sketched in Figma, from the parts Storybook shows. It is a place to think, not
a reference: code, comments and stories never point to it, and nothing here waits for it.
How to sketch is in the workspace's `research/figma-guide.md` (private).

If this file and a person's decision disagree, the decision wins and this file is corrected
in the same piece of work.

## Principles

Studio follows seven design principles. Each has a meaning here, a
rule or check that holds it, and what is still open. Review a change against
them; a finding names the principle it breaks.

| Principle                                                | In Studio                                                                                                                                                                      | Held by                                                                                                                                                            | Open (2026-12-11)                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **Hierarchy**: the important thing reads first           | The map leads; in a panel the title, then the value, then its source. One main action per window. What needs a person shows at a glance                                        | Type scale (`type-ui-*`), one `primary` button per place, state words                                                                                              | None: a pipeline row says "4/6 done" again (4.2)                                           |
| **Progressive disclosure**: show what this step needs    | Filters are a second level; a fact's sources open in its row in Details; cite's steps fold under "Show all"; nothing opens under a list row                                    | Details' folding groups, folded sections in the Agent, the table's filter                                                                                          | None: a fact row lights up only with `onOpen` (2.5), a tree row always toggles             |
| **Consistency**: the same thing looks and works the same | One component per meaning, the same menu in the list and on the map, one wording per situation                                                                                 | This guide, the library, `design-rules.guard.test.ts`, `network-words.guard.test.ts`, `empty-words.guard.test.ts`, every part has stories                          | None                                                                                       |
| **Contrast**: strong only where it matters               | Primary for the one action, destructive red only for removing, state colours always with their word, everything else quiet                                                     | Colour roles above; `contrast.guard.test.ts` (control edges and ring at 3:1); axe on the selected rows, with state words, and menu-target row stories              | None                                                                                       |
| **Accessibility**: WCAG 2.2 AA                           | Every action by keyboard (Shift+F10 opens a row's menu; a ⋮ on hover and focus shows it is there), focus always visible, names on icon buttons, text at AA, works at 200% zoom | axe on every story (`a11y: "error"`), RTL tests by role and name; both lists are trees, one `Disclosure` chevron; `icon-buttons.guard.test.ts`; `e2e/zoom.spec.ts` | The contrast tokens (decided: darken to 3:1)                                               |
| **Proximity**: what belongs together stays together      | A section's facts under it; a fact's sources in its window; a field's rule under the field                                                                                     | Panel and window layouts                                                                                                                                           | A pipeline's own facts open in the left list, a section's on the right: one place for both |
| **Alignment**: a grid, shared edges                      | 4 px spacing scale, fixed control heights and layout widths, labels in one column in a window                                                                                  | Scale tokens; stories that measure edges (EditModal: Edges, Invalid, Long Summary)                                                                                 | None                                                                                       |

How each is improved: a finding goes into the plan with its principle; a fix
comes with a failing test or a story that measures it (as the Agent title and
the edit window's error now do); a rule that can be checked by a machine gets
a check, like the colour, shadow and italic one.

## Where things go

### In code (`studio/frontend`)

| What                           | Where                                                 | With                                                                        |
| ------------------------------ | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| A shadcn control               | `src/components/ui/<name>.tsx`, added by the CLI      | `<name>.stories.tsx`, titled by what it does: `Buttons/<Name>`              |
| A part any screen can use      | `src/components/<name>.tsx`, one per file             | Stories titled the same way: `Forms/<Name>`; JSDoc saying what it is for    |
| An icon                        | `src/components/icons/icon.tsx`, drawn on its 18 grid | The icon stories                                                            |
| A part only one screen uses    | `src/screens/<screen>/<area>/`                        | Stories titled `Studio/<Area>/<Name>` when it takes props; else an RTL test |
| A whole screen, to look at     | `src/screens/<screen>/<screen>-screen.stories.tsx`    | One story per state a person reaches first, on the sample                   |
| A screen's behaviour with data | `src/screens/<screen>/*.test.tsx`                     | React Testing Library on the sample                                         |
| A flow across panels           | `e2e/`                                                | Playwright, on the built app and the sample                                 |
| A new token                    | `tokens/tokens.json`, then `pnpm tokens:build`        | Never by hand in `src/styles/tokens.css`                                    |
| Invented data                  | `public/fixtures/` (the app), `src/test/` (tests)     | Never store's data                                                          |

The Storybook sidebar has two kinds of group. A shared part is grouped by what it does:
Foundations, Buttons, Forms, Menus and pop-ups, Labels, Feedback, Layout. A part one
screen owns is grouped by where it sits: Sign in, or Studio and then Screen, Top bar, List, Map,
Table, Details, Agent, Help. One component is one entry, and its kinds and states are the
stories under it; "All buttons" shows every kind of button side by side. A part no screen
uses is deleted with its stories; the few kept for a screen to come are named, each with
its reason, in `src/test/story-groups.guard.test.ts`.

### In the docs

| What                                                                 | Where                                                                   |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| What a person sits down to do, step by step, and which test walks it | `docs/review-scenarios.md`                                              |
| What the Studio Agent is asked and how it did                        | workspace `research/agent-scenarios.md` (private)                       |
| Requirements for a feature (the why, the owner's decisions)          | workspace `docs/brainstorms/YYYY-MM-DD-<topic>-requirements.md` (local) |
| A plan (phases, steps, findings)                                     | workspace `docs/plans/YYYY-MM-DD-NNN-<type>-<topic>-plan.md` (local)    |

## How things look

The values live in the tokens; this says which to use when. Use a token by its
Tailwind name (`bg-primary`, `type-ui-sm`, `rounded-md`). If no token fits, the token
is missing: say so, do not add a one-off.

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
- Unknown has one mark: the orange word with a dotted underline. The map does not
  mark it (the owner, 2026-12-28). Never a grey value, a blank, a dash or an italic placeholder.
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

### Asking before a delete

A small modal only confirms deleting something that can't be undone, as a chat (the owner,
2026-12-27). Changes to data are still confirmed inline. It is 340 wide: the question names the
thing, one line says what is lost, and more lines come only when they are true. Cancel is
`outline` and has the focus; Delete is `destructive`. A press outside does nothing, and a delete
that failed is said in the modal, which stays (`DeleteChat` in `panels/chats-list.tsx`).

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
  out once; a side panel does the same (below); a row that turns into
  a field glides to its new height in 150 ms and Save and Cancel fade in.
- A side panel slides in and out over 200 ms (`panel-slide.tsx`). The layout takes its
  new shape at once and everything marked `data-glide` travels from where it was by a
  transform: the panels, both ends of the map bar, the map's controls and the table. A
  new control on the map or in its bar gets `data-glide`; without it, it jumps. What a panel narrows takes `data-glide="hold"` (it keeps its old width until the panel covers it), and what sits at its right end `data-glide="end"`. Never
  animate a width here: it lays the page out and draws the map on every frame. The
  ground stays where it is while a panel covers or uncovers it, and pressing again
  turns the slide back from where it stands.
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

### Departures from shadcn

Standard controls follow shadcn base-nova. These differences are intended; do not fix them
back:

- A button or tool that is on uses a light blue tint (`primary-subtle`), where shadcn uses
  grey.
- Pipeline rows are a flush list with dividers, not rounded blocks.
- Hover and pressed colours are tokens (`primary-hover`, `secondary-hover`), where shadcn
  uses opacity. Tints are tokens too (`destructive-subtle`, `topbar-hover`): do not build
  one with an opacity modifier when a token exists.
- Fields are filled: `--input` is the fill, not an edge.

### Switches

The words first, the switch after them at the right edge, one to a row
(the owner, 2026-12-26). The whole row is the label, so a press on the words turns it.

### Icons

Our own set only (`icon.tsx`; Foundations, Icon in Storybook). Nothing of Mapbox's or any other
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

- A change to a part changes its code and its stories in one pull request.
- A new state is a story of the part, never drawn on one screen only.
- `src/test/every-component-has-stories.test.ts` fails a part without stories.
- `src/test/design-rules.guard.test.ts` fails a raw palette or hex colour, a stock
  shadow, or `italic`, with its file and line. A line it allows says why there.
- `src/test/story-groups.guard.test.ts` fails a story outside the sidebar's groups, and a
  mention of a design file in the code.
