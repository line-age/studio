import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { LoadBar } from "./load-bar"

/** The thin bar across the top while the network loads (Figma `LoadBar`, `93:453`). */
const meta = {
  title: "Feedback/LoadBar",
  component: LoadBar,
  args: { loading: true },
  decorators: [
    // It sits at the top of a positioned screen.
    (Story) => (
      <div className="relative h-12 rounded-md border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LoadBar>

export default meta
type Story = StoryObj<typeof meta>

/** Loading: the bar runs most of the way. */
export const Loading: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("progressbar", { name: "Loading" })
    ).toHaveAttribute("aria-valuetext", "Loading")
  },
}

/** Looping: a stripe runs across again and again, for a wait with no end in sight. */
export const Looping: Story = {
  args: { looping: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("progressbar", { name: "Loading" })
    ).toHaveAttribute("aria-valuetext", "Loading")
  },
}

/** Loaded: it completes and fades away. */
export const Loaded: Story = {
  args: { loading: false },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("progressbar", { name: "Loading" })
    ).toHaveAttribute("aria-valuetext", "Loaded")
  },
}
