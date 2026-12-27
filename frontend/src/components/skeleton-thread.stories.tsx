import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { SkeletonThread } from "./skeleton-thread"

/**
 * The Agent's thread while the page opens or the service reads it: a
 * question and an answer's lines, pulsing unless motion is reduced.
 */
const meta = {
  title: "Studio/Agent/Chat/SkeletonThread",
  component: SkeletonThread,
  decorators: [
    (Story) => (
      <div className="w-104 bg-sidebar px-3 pt-2 pb-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SkeletonThread>

export default meta
type Story = StoryObj<typeof meta>

/** As the screen opens: a screen reader hears that the thread is read. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Reading the conversation"
    )
  },
}

/** With the words the Agent says while it opens its conversation. */
export const Opening: Story = {
  args: { label: "Opening the conversation" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Opening the conversation"
    )
  },
}
