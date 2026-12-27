import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import tokensCss from "./tokens.css?raw"

/*
 * The theme as built: every colour, text style and size in the generated
 * tokens.css, read from that file, so a value re-read from Figma shows here
 * with nothing else to change. Compare it with the redesign file's variables.
 */

const ROOT = tokensCss.slice(
  tokensCss.indexOf(":root {"),
  tokensCss.indexOf("}", tokensCss.indexOf(":root {"))
)
const VARIABLES = [...ROOT.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
  ([, name, value]) => ({ name: name!, value: value!.trim() })
)
const COLOURS = VARIABLES.filter((v) => v.value.startsWith("#"))
const NUMBERS = VARIABLES.filter((v) => v.value.endsWith("px"))
const TYPE_STYLES = [
  ...tokensCss.matchAll(
    /@utility (type-[\w-]+) \{[^}]*font-size: ([\d.]+px);[^}]*line-height: ([\d.]+px);[^}]*font-weight: (\d+);/g
  ),
].map(([, name, size, lineHeight, weight]) => ({
  name: name!,
  size: size!,
  lineHeight: lineHeight!,
  weight: weight!,
}))

/** One colour: its swatch, its CSS name and its value. */
function Swatch({ name, value }: { name: string; value: string }) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden
        className="size-8 shrink-0 rounded-md border border-border"
        style={{ background: `var(${name})` }}
      />
      <span className="type-label-strong text-foreground">{name}</span>
      <span className="type-ui-mono-xs text-muted-foreground">{value}</span>
    </li>
  )
}

function Colours() {
  return (
    <ul aria-label="Colours" className="grid grid-cols-3 gap-x-6 gap-y-2 p-4">
      {COLOURS.map((c) => (
        <Swatch key={c.name} {...c} />
      ))}
    </ul>
  )
}

function Type() {
  return (
    <ul aria-label="Text styles" className="flex flex-col gap-3 p-4">
      {TYPE_STYLES.map((t) => (
        <li key={t.name} className="flex items-baseline gap-4">
          <span className="w-44 shrink-0 type-ui-mono-xs text-muted-foreground">
            {t.name} {t.size}/{t.lineHeight} {t.weight}
          </span>
          <span className={`${t.name} text-foreground`}>
            Alder lateral, 1929 to 1931
          </span>
        </li>
      ))}
    </ul>
  )
}

function Scale() {
  return (
    <ul aria-label="Sizes" className="flex flex-col gap-2 p-4">
      {NUMBERS.map((n) => (
        <li key={n.name} className="flex items-center gap-4">
          <span className="w-48 shrink-0 type-label-strong text-foreground">
            {n.name}
          </span>
          <span className="w-16 shrink-0 type-ui-mono-xs text-muted-foreground">
            {n.value}
          </span>
          {n.name.startsWith("--radius-") ? (
            <span
              aria-hidden
              className="size-10 border border-border bg-primary-subtle"
              style={{ borderRadius: `var(${n.name})` }}
            />
          ) : (
            <span
              aria-hidden
              className="h-3 max-w-96 rounded-sm bg-primary-subtle"
              style={{ width: `var(${n.name})` }}
            />
          )}
        </li>
      ))}
    </ul>
  )
}

/** The theme from the redesign file, as Studio builds it. */
const meta = {
  title: "Foundations/Theme",
  parameters: { layout: "fullscreen", width: "fit" },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

/** Every colour variable: the shadcn names Studio keeps and the new roles. */
export const Colors: Story = {
  name: "Colours",
  render: () => <Colours />,
  play: async ({ canvas }) => {
    const list = canvas.getByRole("list", { name: "Colours" })
    await expect(list.children.length).toBe(COLOURS.length)
    await expect(canvas.getByText("--muted-foreground")).toBeVisible()
  },
}

/** Every text style, the redesign's type-* and the older type-ui-*. */
export const TextStyles: Story = {
  name: "Type",
  render: () => <Type />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/^type-heading 15px/)).toBeVisible()
  },
}

/** Radii, control and row heights, region widths. */
export const Sizes: Story = {
  name: "Scale",
  render: () => <Scale />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("--size-table-row")).toBeVisible()
  },
}
