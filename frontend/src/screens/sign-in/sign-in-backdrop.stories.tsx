import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { SignInBackdrop } from "./sign-in-backdrop"

/**
 * What stands behind the sign-in card: a picture of the map, an invented
 * network growing on it, a pale veil and two invented people's pointers.
 * Decoration: only the map's credit can be reached.
 */
const meta = {
  title: "Sign in/SignInBackdrop",
  component: SignInBackdrop,
  parameters: { width: "fit", layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="relative h-200 w-320">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SignInBackdrop>

export default meta
type Story = StoryObj<typeof meta>

/** The map, the network and the pointers; the credit's two links are all that is read. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("link")).toHaveLength(2)
    await expect(canvas.queryByRole("img")).toBeNull()
  },
}
