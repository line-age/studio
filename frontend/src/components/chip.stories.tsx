import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Chip } from "./chip"

/** A small named thing with a way to take it off (Figma Chip, `3:182`). */
const meta = {
  title: "Controls/Chip",
  component: Chip,
  parameters: { width: "fit" },
} satisfies Meta<typeof Chip>

export default meta
type Story = StoryObj<typeof meta>

/** Context: what the next question is about, in the composer. */
export const Context: Story = {
  args: { kind: "context", children: "@ Natural gas" },
}

/** Selection: the selected sections attached to the next question. */
export const Selection: Story = {
  args: {
    kind: "selection",
    children: "3 sections",
    onRemove: fn(),
    removeLabel: "Remove 3 sections",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove 3 sections" })
    )
    await expect(args.onRemove).toHaveBeenCalledOnce()
  },
}

/** Filter: the left list's choice in the table bar. */
export const Filter: Story = {
  args: {
    kind: "filter",
    children: "Pipeline is Harlow lateral",
    onRemove: fn(),
    removeLabel: "Show all sections",
  },
}
