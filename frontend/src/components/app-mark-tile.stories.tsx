import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { AppMarkTile } from "./app-mark-tile"

/** The app mark on its blue tile (Figma `AppMarkTile`, `4:54`). */
const meta = {
  title: "Foundations/AppMarkTile",
  component: AppMarkTile,
  parameters: { width: "fit" },
} satisfies Meta<typeof AppMarkTile>

export default meta
type Story = StoryObj<typeof meta>

/** In the top bar, 22. */
export const TopBar: Story = {
  name: "Top bar",
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("svg")).toHaveAttribute(
      "data-state",
      "still"
    )
  },
}

/** Beside the app's name on the sign-in page, 24. */
export const SignIn: Story = { name: "Sign in", args: { size: "default" } }

/** Signing in: the mark breathes until GitHub's page comes. */
export const Signing: Story = {
  args: { size: "default", state: "thinking" },
}
