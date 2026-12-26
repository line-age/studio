import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import { GroupHead } from "./group-head"

/** Heads a group of rows in Details and folds it (Figma `8:415`). */
const meta = {
  title: "Studio/Details/GroupHead",
  component: GroupHead,
  decorators: [
    (Story) => (
      <div className="w-80 bg-background">
        <Story />
      </div>
    ),
  ],
  args: { title: "Attributes", children: <p className="type-label">Rows</p> },
} satisfies Meta<typeof GroupHead>

export default meta
type Story = StoryObj<typeof meta>

/** Open, as it starts: its rows under it. */
export const Open: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Rows")).toBeVisible()
  },
}

/** Folded by a click on the heading. */
export const Folded: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Attributes" }))
    await waitFor(() => expect(canvas.queryByText("Rows")).toBeNull())
  },
}

/** Starts folded, saying what it comes to until it is opened. */
export const WithAFigure: Story = {
  name: "With a figure",
  args: { title: "Its sections", figure: "7", folded: true },
  play: async ({ canvas, userEvent }) => {
    await waitFor(() => expect(canvas.getByText("7")).toBeVisible())
    await userEvent.click(canvas.getByRole("button", { name: /^Its sections/ }))
    await waitFor(() => expect(canvas.getByText("Rows")).toBeVisible())
    await expect(canvas.queryByText("7")).toBeNull()
  },
}
