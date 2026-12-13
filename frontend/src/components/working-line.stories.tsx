import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { WorkingLine } from "./working-line"

/**
 * The Agent at work (Figma WorkingLine, `8:902`). "(esc to cancel)" is in
 * text/off, `#B6C6D6` on white, under AA: a token question for the owner.
 */
const meta = {
  title: "Agent/WorkingLine",
  component: WorkingLine,
  parameters: { width: "chat", a11y: { test: "todo" } },
  args: { words: "Reading the section and its pipeline" },
} satisfies Meta<typeof WorkingLine>

export default meta
type Story = StoryObj<typeof meta>

/** Reading store. */
export const Reading: Story = {}

/** A search, with Esc or a press to stop it. */
export const Searching: Story = {
  args: {
    searching: true,
    words: "Searching the web · source 3 of 5",
    onStop: fn(),
    stopLabel: "Stop the search",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Stop the search" })
    )
    await expect(args.onStop).toHaveBeenCalledOnce()
  },
}
