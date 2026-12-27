import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { StatusLabel } from "./status-label"

/**
 * The one mark for Unknown, and its cited twin (Figma `StatusLabel`,
 * `61:51`). The word is always there; colour never stands alone.
 */
const meta = {
  title: "Labels/StatusLabel",
  component: StatusLabel,
  args: { status: "unknown" },
} satisfies Meta<typeof StatusLabel>

export default meta
type Story = StoryObj<typeof meta>

/** Unknown: the orange word with a dotted underline, never a blank or a dash. */
export const Unknown: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}

/** A count in words, as a list cell says how many claims are Unknown. */
export const UnknownCount: Story = {
  name: "Unknown, with a count",
  args: { children: "4 Unknown" },
}

/** Every required claim cited: green, with a tick. */
export const Cited: Story = {
  args: { status: "cited" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("All cited")).toBeVisible()
  },
}

/** The small size, as the fact window uses it in a sentence. */
export const Small: Story = {
  render: () => (
    <p className="type-ui-sm">
      Pipeline: <StatusLabel status="unknown" size="sm" />
    </p>
  ),
}
