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

Find a part in `figma/parts.json`: it pairs every part of the app with its Figma name and
node id, or says why it has none. It is the one place for ids; guides, comments and
stories name a Figma part by its name only.

A part's drawn size and its variables are what count. A size written in a component's
description may be out of date.

The app and Storybook draw everything 10% larger than the design (`--ui-scale: 1.1`). Take
a size from the token or the CSS; a size measured on the screen is divided by 1.1.

## Sketching a feature

1. **List the parts it needs** and look each one up in Storybook, which shows the app as
   it is. Start it with `pnpm storybook`; its agent tools (`AGENTS.md`, "Storybook for
   agents") work only while it runs.
2. **Find each part's twin** in `figma/parts.json`, and run `pnpm figma:report`. If the
   report lists a twin as changed or never matched, compare it with its story and correct
   the twin first. A part marked `missing` has no twin yet: draw it in the library from
   its story first, and give its entry the new name and id.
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

1. Run `pnpm figma:report`: it lists the parts whose code changed since Figma was last
   matched to them.
2. Bring each library part level with what shipped: kinds, states, contents, variables.
   Its description says when to use the part, never how large it is.
3. Bring level any drawing of a whole screen that shows it.
4. Read the library into the repository again (below), then
   `pnpm figma:matched components/chip.tsx` for each part that is level now. Only after
   looking at both; a change nobody can see is marked too.
5. Set the sketch's card to built, with the pull request and the date.

A sketch the owner turns down gets the reason and the date. Its new parts never enter the
library.

## The pairing list

`figma/parts.json` has one entry for each file that draws a part, with a story or not.
`figma-parts.guard.test.ts` fails when one is missing. An entry holds one of:

- `figma`: the Figma names and node ids. A file that draws several parts lists them all.
  `shared` is set when another entry already holds the same Figma part.
- `none`: why the part needs none of its own (it loads, holds data, or fills another part).
- `missing`: it should have one and does not yet.

`matched` is written by `pnpm figma:matched`, never by hand. `pnpm figma:report` needs no
network, and what it lists never fails a check.

### Reading the library into the repository

`figma/library.json` is the last reading of the library, for the report only. To refresh
it, run these with `use_figma`, one page to a call, and write the answers into the file in
its own shape, with `readAt` set to the day. Leave out parts named `Sketch/`.

```js
// The parts on one page: Components, then any page that defines more.
const page = figma.root.children.find((p) => p.name === "Components")
await figma.setCurrentPageAsync(page)
return page
  .findAllWithCriteria({ types: ["COMPONENT", "COMPONENT_SET"] })
  .filter((n) => n.parent.type !== "COMPONENT_SET")
  .map((n) => {
    const set = n.type === "COMPONENT_SET"
    const drawn = set ? n.defaultVariant : n
    const kinds = {}
    for (const [key, d] of Object.entries(set ? n.componentPropertyDefinitions : {}))
      if (d.type === "VARIANT") kinds[key] = d.variantOptions
    const [width, height] = [drawn.width, drawn.height].map(Math.round)
    return { name: n.name, id: n.id, page: page.name, kinds, width, height }
  })
```

```js
// Every variable, with its value in the first mode, and the styles.
const hex = ({ r, g, b, a = 1 }) =>
  "#" +
  [r, g, b, ...(a < 1 ? [a] : [])]
    .map((x) => Math.round(x * 255).toString(16).padStart(2, "0"))
    .join("")
const { variables: v } = figma
const valueOf = async (variable) => {
  const set = await v.getVariableCollectionByIdAsync(variable.variableCollectionId)
  const value = variable.valuesByMode[set.modes[0].modeId]
  if (value?.type !== "VARIABLE_ALIAS") return value
  return valueOf(await v.getVariableByIdAsync(value.id))
}
const variables = []
for (const set of await v.getLocalVariableCollectionsAsync())
  for (const id of set.variableIds) {
    const one = await v.getVariableByIdAsync(id)
    const value = await valueOf(one)
    variables.push({
      collection: set.name,
      name: one.name,
      css: one.codeSyntax.WEB ?? null,
      value: one.resolvedType === "COLOR" ? hex(value) : value,
    })
  }
const textStyles = (await figma.getLocalTextStylesAsync()).map((s) => ({
  name: s.name,
  font: `${s.fontName.family} ${s.fontName.style}`,
  size: s.fontSize,
  line: s.lineHeight.value ?? null,
}))
const effectStyles = (await figma.getLocalEffectStylesAsync()).map((s) => s.name)
return { variables, textStyles, effectStyles }
```

## Tokens

- In code: `tokens/figma-tokens.json` (what was read) and `src/styles/tokens.css`
  (generated). Never edit `tokens.css` by hand. Each entry's `from` says where its value
  comes from: a variable in the redesign file, Lineage's own palette and scale, or
  `kept`, a value with no variable there yet.
- In Figma: the variable collections `Color` and `Scale`, the text styles `text/*` and
  the effect style `shadow/float`. The variables have names of their own (`text/muted`,
  `surface/band`, `accent/default`); the CSS keeps its names where the meaning matches.
- Muted text (`--muted-foreground`) reads at 4.5:1 on white, the band, a field's fill and the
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
`disabled` are props. Where a part has another name in code, `figma/parts.json` says so.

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

The library is being matched to the app; `pnpm figma:report` says how far it is. Until
that is done, trust the app for:

- MapBar has no Filter button, and SelectionBar is not in its short form.
- AgentPanel is drawn 360 wide; the app's is 420.
- Corner radii are 3.5, 6, 7, 10.5 and 14; the app's are 4, 6, 8, 12 and 16.
- Input, Select, Textarea, DateField, AttributeRow and Toast: in the app the toast is a
  light card, Details' fields are 28 high, pointing at a field shows an edge, the filter's
  number box is filled, and DateField leads with a calendar icon.
