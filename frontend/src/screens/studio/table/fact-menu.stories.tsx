import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "@/components/ui/button"

import { FactMenu } from "./fact-menu"

/** The facts a row can ask about (Figma FactMenu, `13:1199`). */
const meta = {
  title: "Studio/Table/FactMenu",
  component: FactMenu,
  args: {
    trigger: <Button variant="ghost">Add filter</Button>,
    facts: [
      { key: "pipeline", label: "Line", type: "enum", plural: "lines" },
      { key: "owner", label: "Owner", type: "text", plural: "owners" },
      { key: "size", label: "Voltage", type: "number", plural: "voltages" },
      { key: "first_seen", label: "First seen", type: "year", plural: "years" },
    ],
    onPick: fn(),
  },
} satisfies Meta<typeof FactMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Open, searched: only the facts whose name holds the words. */
export const Searched: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add filter" }))
    await userEvent.type(
      await screen.findByRole("searchbox", { name: "Search facts" }),
      "own"
    )
    await expect(screen.queryByRole("button", { name: /Line/ })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: /Owner/ }))
    await expect(args.onPick).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("list")).toBeNull())
  },
}

/** By keyboard: Down goes into the list, Up at its top goes back to the box. */
export const ByKeyboard: Story = {
  name: "By keyboard",
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add filter" }))
    const box = await screen.findByRole("searchbox", { name: "Search facts" })
    await waitFor(() => expect(box).toHaveFocus())
    await userEvent.keyboard("{ArrowDown}")
    await expect(screen.getByRole("button", { name: /Line/ })).toHaveFocus()
    await userEvent.keyboard("{ArrowUp}")
    await expect(box).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}")
    await expect(args.onPick).toHaveBeenCalledWith(
      expect.objectContaining({ key: "owner" })
    )
  },
}

/** Nothing by that name: it says what was typed. */
export const NothingFound: Story = {
  name: "Nothing found",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add filter" }))
    await userEvent.type(
      await screen.findByRole("searchbox", { name: "Search facts" }),
      "zz"
    )
    await waitFor(() =>
      expect(screen.getByText("Nothing matches “zz”.")).toBeVisible()
    )
  },
}
