import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { YourMessage } from "./your-message"

/** What the person sent (Figma YourMessage, `8:790`). Invented words. */
const meta = {
  title: "Studio/Agent/Chat/YourMessage",
  component: YourMessage,
  parameters: { width: "chat" },
} satisfies Meta<typeof YourMessage>

export default meta
type Story = StoryObj<typeof meta>

/** One line, hugging its text on the right. */
export const Short: Story = {
  args: { children: "Find the diameter of Pell Creek to Orrin." },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("Find the diameter of Pell Creek to Orrin.")
    ).toBeVisible()
  },
}

/** A long message wraps inside its width. */
export const Long: Story = {
  args: {
    children:
      "Of these, only the ones with no owner, first seen on the 1937 map, in a pipeline that runs through two states.",
  },
}
