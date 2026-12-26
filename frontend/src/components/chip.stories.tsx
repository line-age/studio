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

/** Filter: the left list's choice in the table bar. */
export const Filter: Story = {
  args: {
    children: "Pipeline is Harlow lateral",
    onRemove: fn(),
    removeLabel: "Show all sections",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Show all sections" })
    )
    await expect(args.onRemove).toHaveBeenCalledOnce()
  },
}
