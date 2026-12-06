import type { Meta, StoryObj } from "@storybook/react-vite"

import { Bubble } from "./bubble"

/** Your own message in the conversation (Figma `Bubble`, `81:336`). */
const meta = {
  title: "Parts/Bubble",
  component: Bubble,
  args: { children: "Who owned this section in 1950?" },
  parameters: { width: "chat" },
} satisfies Meta<typeof Bubble>

export default meta
type Story = StoryObj<typeof meta>

/** A short question. */
export const Short: Story = {}

/** A long question wraps inside the bubble. */
export const Long: Story = {
  args: {
    children:
      "Which maps show the stretch between Harlow and Brecken, and does any of them letter a diameter or the name of the company that owned it before the merger?",
  },
}
