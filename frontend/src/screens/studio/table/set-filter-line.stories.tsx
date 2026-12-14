import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { SetFilterLine } from "./set-filter-line"

/**
 * A filter the chat (or a link) set, shown in the table's filter as a line
 * that can only be taken off.
 */
const meta = {
  title: "Studio/Table/SetFilterLine",
  component: SetFilterLine,
  parameters: { width: "chat-wide" },
  args: {
    lead: "Where",
    label: "First shown by the 1931 edition",
    hint: "Only sections first shown by the 1931 edition.",
    onRemove: fn(),
  },
} satisfies Meta<typeof SetFilterLine>

export default meta
type Story = StoryObj<typeof meta>

/** The first line of the filter: its words, and a cross that takes it off. */
export const First: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getByText("First shown by the 1931 edition")
    ).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", {
        name: "Remove First shown by the 1931 edition",
      })
    )
    await expect(args.onRemove).toHaveBeenCalled()
  },
}

/** After another line, it leads with And; long words are cut. */
export const LongAfterAnother: Story = {
  name: "Long, after another",
  args: {
    lead: "And",
    label: "Unknown owner, operator, build date and first seen",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("And")).toBeVisible()
  },
}
