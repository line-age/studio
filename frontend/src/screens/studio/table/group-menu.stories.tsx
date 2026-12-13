import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "@/components/ui/button"

import { GroupMenu } from "./group-menu"

/** What the table groups by (Figma GroupMenu, `13:1460`). */
const meta = {
  title: "Studio/Table/GroupMenu",
  component: GroupMenu,
  args: {
    trigger: <Button variant="ghost">Group</Button>,
    choices: [
      { key: "first_seen", label: "First seen", groups: 9 },
      { key: "state", label: "State", groups: 4 },
      { key: "length", label: "Length", groups: 4 },
    ],
    chosen: null,
    onPick: fn(),
  },
} satisfies Meta<typeof GroupMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Not grouped: None ticked; choosing a fact groups by it. */
export const NotGrouped: Story = {
  name: "Not grouped",
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Group" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /First seen/ })
    )
    await expect(args.onPick).toHaveBeenCalledWith("first_seen")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}

/** Grouped by First seen: its tick, and None takes the grouping off. */
export const Grouped: Story = {
  args: {
    chosen: "first_seen",
    trigger: <Button variant="ghost">Group: First seen</Button>,
  },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button"))
    await userEvent.click(await screen.findByRole("menuitem", { name: "None" }))
    await expect(args.onPick).toHaveBeenCalledWith(null)
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}
