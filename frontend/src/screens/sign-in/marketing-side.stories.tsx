import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { MarketingSide } from "./marketing-side"

/**
 * The dark half of the sign-in page (Figma "A2. Marketing view", `28:2337`):
 * Studio at work on an invented map. The picture is hidden from assistive
 * technology; only the headline and its line are read.
 */
const meta = {
  title: "Sign in/MarketingSide",
  component: MarketingSide,
  parameters: { width: "fit" },
  decorators: [
    (Story) => (
      <div className="flex h-200 w-190">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MarketingSide>

export default meta
type Story = StoryObj<typeof meta>

/** The headline, the map with one section selected, its card, the Agent and two people's pointers. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("heading", {
        name: "The studio for traced network data.",
      })
    ).toBeVisible()
    // Nothing in the picture can be pressed.
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument()
  },
}
