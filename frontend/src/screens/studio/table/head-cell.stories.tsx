import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { HeadCell } from "./head-cell"

/** A column's head (Figma HeadCell, `6:320`). */
const meta = {
  title: "Studio/Table/HeadCell",
  component: HeadCell,
  decorators: [
    (Story) => (
      <table>
        <thead>
          <tr>
            <Story />
          </tr>
        </thead>
      </table>
    ),
  ],
  args: {
    label: "Owner",
    type: "text",
    width: 150,
    onSort: fn(),
    onHide: fn(),
  },
} satisfies Meta<typeof HeadCell>

export default meta
type Story = StoryObj<typeof meta>

/** A plain column: badge, name, chevron; the chevron opens its menu. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Owner" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Hide column" })
    )
    await expect(args.onHide).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}

/** The name column, tinted (Key=yes). */
export const Name: Story = {
  args: { label: "Section", name: true, width: 214, onHide: undefined },
}

/** Sorted Z to A: the arrow takes the chevron's place, in blue. */
export const Sorted: Story = {
  args: { label: "Diameter", type: "number", width: 100, sorted: "desc" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("columnheader")).toHaveAttribute(
      "aria-sort",
      "descending"
    )
  },
}
