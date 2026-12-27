import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Chevron } from "./chevron"

/** The one chevron of everything that opens in place. */
const meta = {
  title: "Foundations/Chevron",
  component: Chevron,
  args: { open: false },
} satisfies Meta<typeof Chevron>

export default meta
type Story = StoryObj<typeof meta>

/** Before the words, closed: it points right. */
export const Closed: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("svg")).toHaveStyle({
      rotate: "-90deg",
    })
  },
}

/** Before the words, open: it points down. */
export const Open: Story = { args: { open: true } }

/** After the words, closed: it points down. */
export const EndClosed: Story = { args: { at: "end" } }

/** After the words, open: it points up. */
export const EndOpen: Story = {
  args: { at: "end", open: true },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("svg")).toHaveStyle({
      rotate: "180deg",
    })
  },
}
