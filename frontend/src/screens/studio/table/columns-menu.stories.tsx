import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen } from "storybook/test"

import { ColumnsMenu } from "./columns-menu"

/** The Columns button: tick the columns to show (not drawn in Figma). */
const meta = {
  title: "Studio/Table/ColumnsMenu",
  component: ColumnsMenu,
  args: {
    columns: [
      { id: "name", label: "Section", shown: true },
      { id: "code", label: "Code", shown: true },
      { id: "owner", label: "Owner", shown: false },
    ],
    onToggle: fn(),
  },
} satisfies Meta<typeof ColumnsMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Open, with one column hidden: ticking it brings it back. */
export const OneHidden: Story = {
  name: "One hidden",
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Columns" }))
    const owner = await screen.findByRole("menuitemcheckbox", { name: "Owner" })
    await expect(owner).not.toBeChecked()
    await userEvent.click(owner)
    await expect(args.onToggle).toHaveBeenCalledWith("owner", true)
  },
}
