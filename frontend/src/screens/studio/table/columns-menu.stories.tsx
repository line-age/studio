import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen } from "storybook/test"

import { ColumnsMenu } from "./columns-menu"

/** The Columns button: tick the columns to show (not drawn in Figma). */
const meta = {
  title: "Studio/Table/ColumnsMenu",
  component: ColumnsMenu,
  args: {
    columns: [
      { id: "name", label: "Section", shown: true, held: true },
      { id: "status", label: "Status", shown: true, held: true },
      { id: "owner", label: "Owner", shown: false, held: false },
    ],
    onToggle: fn(),
  },
} satisfies Meta<typeof ColumnsMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Open: a column no section has a value for stands apart, and a tick shows it. */
export const OneNotHeld: Story = {
  name: "One no section has",
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Columns" }))
    await expect(
      await screen.findByRole("group", { name: "In this network" })
    ).toBeInTheDocument()
    await expect(
      screen.getByRole("group", { name: "No section has one yet" })
    ).toBeInTheDocument()
    const owner = screen.getByRole("menuitemcheckbox", { name: "Owner" })
    await expect(owner).not.toBeChecked()
    await userEvent.click(owner)
    await expect(args.onToggle).toHaveBeenCalledWith("owner", true)
  },
}

/** Every column has a value somewhere: one group, no second heading. */
export const AllHeld: Story = {
  name: "All held",
  args: {
    columns: [
      { id: "name", label: "Section", shown: true, held: true },
      { id: "status", label: "Status", shown: false, held: true },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Columns" }))
    await expect(
      await screen.findByRole("group", { name: "In this network" })
    ).toBeInTheDocument()
    await expect(
      screen.queryByRole("group", { name: "No section has one yet" })
    ).toBeNull()
  },
}
