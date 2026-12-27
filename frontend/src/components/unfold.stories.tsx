import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import { Unfold } from "./unfold"

/** Something shown and hidden in place, as a group of rows or a fact's claims. */
const meta = {
  title: "Layout/Unfold",
  component: Unfold,
  args: { open: true, children: <p className="type-label">Rows</p> },
} satisfies Meta<typeof Unfold>

export default meta
type Story = StoryObj<typeof meta>

/** Open: what it holds shows. */
export const Open: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Rows")).toBeVisible())
  },
}

/** Closed: what it holds is gone, for a screen reader too. */
export const Closed: Story = {
  args: { open: false },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Rows")).toBeNull()
  },
}
