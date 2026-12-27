import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Button } from "@/components/ui/button"

import { ChooseOrAdd } from "./choose-or-add"

/** Choose a value, or type a new one to add it (Figma ChooseOrAdd, `13:1525`). */
const meta = {
  title: "Studio/Table/ChooseOrAdd",
  component: ChooseOrAdd,
  args: {
    trigger: <Button variant="outline">Harlow trunk</Button>,
    label: "Line of Harlow yard to Harlow",
    choices: [
      { id: "l-1", label: "Harlow trunk" },
      { id: "l-2", label: "Dunmere lateral" },
    ],
    chosen: "l-1",
    none: "In no line",
    onChoose: fn(),
    onAdd: fn(),
    onNone: fn(),
  },
} satisfies Meta<typeof ChooseOrAdd>

export default meta
type Story = StoryObj<typeof meta>

/** Open: the values, the one held ticked, and In no line. */
export const Choose: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Harlow trunk" }))
    await userEvent.click(
      await screen.findByRole("button", { name: "Dunmere lateral" })
    )
    await expect(args.onChoose).toHaveBeenCalledWith("l-2")
    await waitFor(() => expect(screen.queryByRole("list")).toBeNull())
  },
}

/** A new name typed: Add it. */
export const Add: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Harlow trunk" }))
    await userEvent.type(
      await screen.findByRole("searchbox", { name: args.label }),
      "Ashby spur"
    )
    await userEvent.click(screen.getByRole("button", { name: /Add/ }))
    await expect(args.onAdd).toHaveBeenCalledWith("Ashby spur")
    await waitFor(() => expect(screen.queryByRole("list")).toBeNull())
  },
}
