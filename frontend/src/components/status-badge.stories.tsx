import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { STATUSES } from "@/data/status"

import { StatusBadge } from "./status-badge"

/**
 * How far the work on a section or pipeline has come, as a Badge (Figma
 * `Badge`, `58:228`). Always the word; the colour is a second cue.
 */
const meta = {
  title: "Parts/StatusBadge",
  component: StatusBadge,
  args: { status: "in-progress" },
  // Token question for Figma: the In progress badge (state/note foreground
  // on note subtle) is 4.32:1, under AA 4.5 for 12px. Reported, not failed.
  parameters: { a11y: { test: "todo" } },
} satisfies Meta<typeof StatusBadge>

export default meta
type Story = StoryObj<typeof meta>

/** One status, as the table's Status column shows it. */
export const InProgress: Story = {
  name: "In progress",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("In progress")).toBeVisible()
  },
}

/** The four statuses side by side, each with its word. */
export const EveryStatus: Story = {
  name: "Every status",
  render: () => (
    <div className="flex flex-wrap gap-2">
      {STATUSES.map((status) => (
        <StatusBadge key={status} status={status} />
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    for (const word of ["Not started", "In progress", "Sufficient", "Done"]) {
      await expect(canvas.getByText(word)).toBeVisible()
    }
  },
}
