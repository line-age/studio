import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "@/components/ui/button"

import { ColumnMenu } from "./column-menu"

/** A column's menu (Figma ColumnMenu, `6:493`): two sorts and Hide. */
const meta = {
  title: "Studio/Table/ColumnMenu",
  component: ColumnMenu,
  args: {
    trigger: <Button variant="outline">Owner</Button>,
    onSort: fn(),
    onHide: fn(),
  },
} satisfies Meta<typeof ColumnMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Open: Sort A to Z, Sort Z to A, then Hide column. */
export const Open: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Owner" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sort Z to A" })
    )
    await expect(args.onSort).toHaveBeenCalledWith(true)
    // Closed again once chosen; nothing of it stays for a screen reader.
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}

/** The name column cannot be hidden: the menu only sorts. */
export const SortOnly: Story = {
  name: "Sort only",
  args: { onHide: undefined },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Owner" }))
    // The menu fades in.
    await waitFor(() =>
      expect(
        screen.getByRole("menuitem", { name: "Sort A to Z" })
      ).toBeVisible()
    )
    await expect(
      screen.queryByRole("menuitem", { name: "Hide column" })
    ).toBeNull()
  },
}
