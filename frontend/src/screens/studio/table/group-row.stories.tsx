import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { GroupRow } from "./group-row"

/** One group's head in a grouped table (Figma GroupRow, `13:1423`). */
const meta = {
  title: "Studio/Table/GroupRow",
  component: GroupRow,
  parameters: { width: "map" },
  decorators: [
    (Story) => (
      <table className="w-full">
        <tbody>
          <Story />
        </tbody>
      </table>
    ),
  ],
  args: {
    columns: 4,
    label: "1931",
    meta: "14 sections · 212 km",
    open: true,
    selected: "none",
    onToggleOpen: fn(),
    onToggleSelected: fn(),
  },
} satisfies Meta<typeof GroupRow>

export default meta
type Story = StoryObj<typeof meta>

/** Open, nothing selected: the box selects the whole group. */
export const Open: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("checkbox", { name: "Select every section of 1931" })
    )
    await expect(args.onToggleSelected).toHaveBeenCalled()
  },
}

/** Part of the group selected: the box reads some. */
export const SomeSelected: Story = {
  name: "Some selected",
  args: { selected: "some" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("checkbox")).toHaveAttribute(
      "aria-checked",
      "mixed"
    )
  },
}

/** Folded: the chevron points right and unfolds it. */
export const Folded: Story = {
  args: { open: false, selected: "all" },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Unfold 1931" }))
    await expect(args.onToggleOpen).toHaveBeenCalled()
  },
}
