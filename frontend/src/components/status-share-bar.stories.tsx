import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { StatusShareBar } from "./status-share-bar"

/**
 * A group's sections by status, as one thin bar (the table's Status column).
 * The same split is its spoken label; the bar is never the only cue.
 */
const meta = {
  title: "Parts/StatusShareBar",
  component: StatusShareBar,
  args: {
    counts: { "not-started": 3, "in-progress": 2, sufficient: 1, done: 4 },
    className: "w-24",
  },
} satisfies Meta<typeof StatusShareBar>

export default meta
type Story = StoryObj<typeof meta>

/** Every status present, in order. */
export const Mixed: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", {
        name: "3 not started, 2 in progress, 1 sufficient, 4 done",
      })
    ).toBeVisible()
  },
}

/** All done: one green bar. */
export const AllDone: Story = {
  name: "All done",
  args: {
    counts: { "not-started": 0, "in-progress": 0, sufficient: 0, done: 6 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("img", { name: "6 done" })).toBeVisible()
  },
}

/** No sections: the empty track, said as such. */
export const Empty: Story = {
  args: {
    counts: { "not-started": 0, "in-progress": 0, sufficient: 0, done: 0 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("img", { name: "No sections" })).toBeVisible()
  },
}

/** On a selected row the grey track turns white. */
export const OnASelectedRow: Story = {
  name: "On a selected row",
  decorators: [
    (Story) => (
      <div data-selected className="bg-selected p-2">
        <Story />
      </div>
    ),
  ],
}
