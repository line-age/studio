import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { EmptyChat } from "./empty-chat"

/**
 * The Agent chat before anything is asked (Figma section 28, board C 1):
 * what to ask, and that a change waits for approval.
 */
const meta = {
  title: "Studio/Agent/Chat/EmptyChat",
  component: EmptyChat,
  parameters: { width: "chat" },
} satisfies Meta<typeof EmptyChat>

export default meta
type Story = StoryObj<typeof meta>

/** The only state: two lines. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("Ask about what is on screen, or ask for a change.")
    ).toBeVisible()
  },
}
