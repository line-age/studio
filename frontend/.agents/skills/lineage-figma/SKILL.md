---
name: lineage-figma
description: Project facts for sketching in Lineage's Figma file and for turning it into code in this app. Use whenever a feature is to be sketched, drawn or mocked up, a component or screen is built or changed from Figma, design tokens are refreshed, or the UI is checked against the design. Holds the one file to use, the route for a new sketch, how to read Figma, the naming rules and the deliberate departures from shadcn.
---

# Lineage Figma: project facts

There is one design file: the redesign file, key `JKCKbCn6zXgauIJMBfSC4I`. An older file
exists and is archived. Do not read it, copy from it or add to it; if a link leads to a
file with another key, stop and look the part up here instead.

**For a part that is built, the app is right.** Where Figma and the app differ, Figma is
corrected. Figma leads only for what is not built yet.

What goes on which page, and which colour, type, spacing, motion and words to use, is
`docs/design-system.md`. Read it first. For the mechanics use the Figma plugin's skills:
`figma-use` before writing or running a script, `figma-design-to-code` before
`get_design_context`. For shadcn components use the `shadcn` skill in this directory.

The person signs in to Figma themselves. Never ask for a token or store one.

## Reading the file

Read with a `use_figma` script. It always answers from the live file. Other read tools
can be answered from a copy saved earlier: a reply that says it is a cached result may be
weeks old, so read the same thing again with `use_figma`.

Find a part by its name on the page that holds it. Ids go stale and are not written in
guides or comments.

A part's drawn size and its variables are what count. A size written in a component's
description may be out of date.

The app and Storybook draw everything 10% larger than the design (`--ui-scale: 1.1`). Take
a size from the token or the CSS; a size measured on the screen is divided by 1.1.

## Sketching a feature

1. **List the parts it needs** and look each one up in Storybook, which shows the app as
   it is. Start it with `pnpm storybook`; its agent tools (`AGENTS.md`, "Storybook for
   agents") work only while it runs.
2. **Find each part's twin** by the same name in the library: the Components page.
   Compare the two. If the twin is behind the app, correct the twin first.
3. **Start from the app as it is**: run it on the sample (`pnpm dev`) and lay the screen
   out from library parts to match. Do not copy an old sketch; many show parts that have
   since changed.
4. **Change only what the feature needs.** Every part is an instance and is never
   detached. Every colour, size and radius is a variable, every text has a text style.
5. **Label what is new.** A part the app does not have yet carries the word "New" beside
   it and stays on the sketch. It joins the library when it is built, not before.
6. **Place it in a section of its own** on the Screens page, named "Sketch: " and the
   feature in plain words, with the card first: its state (open, building, built, turned
   down), what it decides, and the date.
7. **Look at it** beside the running app before showing it: the only differences should be
   the idea.

Two libraries from outside, Material 3 and Simple Design System, may be offered by a
search of the design system. Nothing from them is used.

## After a change is merged

A pull request never waits for Figma. Once a change a person can see has merged, the same
piece of work goes on until Figma has it:

1. Bring the library part level with what shipped: kinds, states, contents, variables.
   Its description says when to use the part, never how large it is.
2. Bring level any drawing of a whole screen that shows it.
3. Set the sketch's card to built, with the pull request and the date.

A sketch the owner turns down gets the reason and the date. Its new parts never enter the
library.

## Tokens

- In code: `tokens/figma-tokens.json` (what was read) and `src/styles/tokens.css`
  (generated). Never edit `tokens.css` by hand. Each entry's `from` says where its value
  comes from: a variable in the redesign file, Lineage's own palette and scale, or
  `kept`, a value with no variable there yet.
- In Figma: the variable collections `Color` and `Scale`, the text styles `text/*` and
  the effect style `shadow/float`. The variables have names of their own (`text/muted`,
  `surface/band`, `accent/default`); the CSS keeps its names where the meaning matches.
- Muted text is `#5a6e83`, so it reads at 4.5:1 on white, the band, a field's fill and the
  blue tint (the owner, 2026-12-13). The word Unknown (`#c2570c`) is 4.5:1 on white only
  and is never text on the band. `contrast.guard.test.ts` checks both.
- Fields are filled: `--input` is the fill, not an edge. The focus ring (`--ring`) is what
  must reach 3:1.
- Tailwind names derived from them:
  - colour: `bg-primary`, `bg-band`, `text-state-unknown-foreground`, `border-border-subtle`
  - radius: `rounded-sm` 4, `-md` 6, `-lg` 8, `-xl` 12, `-2xl` 16
  - sizes: `h-control-xs` and its like, `h-row`, `h-bar`, `h-topbar`; widths `w-agent`,
    `w-panel-left`, `w-panel-right`, `w-card`. The values are in `tokens.css`
  - text: `type-heading`, `type-title`, `type-body`, `type-body-strong`, `type-label`,
    `type-label-strong`, `type-meta`, `type-micro`, `type-micro-strong`, `type-badge`,
    `type-display`; the older `type-ui-*` names stay, sized to the redesign. They are
    `type-*` and not `text-*` because `cn()` would merge `text-*` with a text colour and
    drop one
  - shadows: `shadow-float`, `shadow-panel`, `shadow-popover`, `shadow-map-control`,
    `shadow-focus-ring`
- Tints are their own tokens with alpha in the value (`destructive-subtle`,
  `topbar-hover`). Do not build a tint with an opacity modifier when a token exists.

### Refreshing tokens

1. Read with a `use_figma` script: every variable in `Color` and `Scale` (name, type,
   value resolved through aliases), every `text/*` text style, every effect style.
2. Compare with `tokens/figma-tokens.json`. For a token the app already uses, a different
   value in Figma is Figma's to correct. A new variable gets a CSS name after its own
   (`surface/band` is `--band`); set `readAt`.
3. `pnpm tokens:build`, then `pnpm tokens:check`.

## Names: Figma to code

The React component keeps the Figma name (`PipelineRow`); the file is kebab-case
(`pipeline-row.tsx`). A Figma variant property is a prop of the same name in camelCase. A
Figma `State` variant (hover, pressed, focus) is CSS state, not a prop; `selected` and
`disabled` are props. A few parts have another name in code: GroupLabel is `list-group`.

Standard controls follow shadcn **base-nova** (Base UI): add them with the shadcn CLI,
then theme them through tokens. Each Figma component's description holds its usage note.
Read it before building.

## Deliberate departures from shadcn

These are intended. Do not "fix" them back to shadcn defaults.

- A button or tool that is on uses a light blue tint (`primary-subtle`), where shadcn uses
  grey.
- Pipeline rows are a flush list with dividers, not rounded blocks.
- Hover and pressed colours are tokens (`primary-hover`, `secondary-hover`), where shadcn
  uses opacity.

## Not level yet (2026-12-27)

The library is being matched to the app. Until that is done, trust the app for:

- MapBar has no Filter button, and SelectionBar is not in its short form.
- AgentPanel is drawn 360 wide; the app's is 420.
- Corner radii are 3.5, 6, 7, 10.5 and 14; the app's are 4, 6, 8, 12 and 16.
- Input, Select, Textarea, DateField, AttributeRow and Toast: in the app the toast is a
  light card, Details' fields are 28 high, pointing at a field shows an edge, the filter's
  number box is filled, and DateField leads with a calendar icon.
