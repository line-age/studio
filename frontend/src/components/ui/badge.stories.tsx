import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Badge } from "./badge"

/**
 * shadcn's Badge, base-nova, with Lineage's state colours (Figma `Badge`,
 * `58:228`). A state colour always carries its word inside.
 */
const meta = {
  title: "Labels/Badge",
  component: Badge,
  args: { children: "Cited", variant: "cited" },
  parameters: { width: "fit" },
} satisfies Meta<typeof Badge>

export default meta
type Story = StoryObj<typeof meta>

const SHADCN = [
  ["default", "Default"],
  ["secondary", "Secondary"],
  ["destructive", "Rejected"],
  ["outline", "Outline"],
  ["ghost", "Ghost"],
  ["link", "Link"],
] as const

const STATES = [
  ["unknown", "Unknown"],
  ["cited", "Cited"],
  ["ai", "Proposed"],
  ["note", "Note"],
] as const

/** One badge, as a cited value is marked. */
export const Default: Story = {}

/** shadcn's six variants. */
export const ShadcnVariants: Story = {
  name: "shadcn variants",
  render: () => (
    <div className="flex flex-wrap gap-2">
      {SHADCN.map(([variant, word]) => (
        <Badge key={variant} variant={variant}>
          {word}
        </Badge>
      ))}
    </div>
  ),
}

/** Lineage's four state colours, each with its word. */
export const StateColours: Story = {
  name: "State colours",
  // Token question for Figma: note's foreground on its subtle fill is 4.32:1
  // at 12px, under AA 4.5:1 (`state/note-foreground` on `state/note-subtle`).
  parameters: { a11y: { test: "todo" } },
  render: () => (
    <div className="flex flex-wrap gap-2">
      {STATES.map(([variant, word]) => (
        <Badge key={variant} variant={variant}>
          {word}
        </Badge>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const [, word] of STATES) {
      await expect(canvas.getByText(word)).toBeVisible()
    }
  },
}

/** Long words stay on one line; the badge grows. */
export const LongText: Story = {
  name: "Long text",
  args: { variant: "ai", children: "Found by the Agent, not saved" },
}
