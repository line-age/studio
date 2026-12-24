import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { SetRow } from "./set-row"

/** All sections and Unplaced at the top of the left list (Figma `4:117`). */
const meta = {
  title: "Studio/List/SetRow",
  component: SetRow,
  args: { label: "All sections", count: 128, onClick: fn() },
} satisfies Meta<typeof SetRow>

export default meta
type Story = StoryObj<typeof meta>

/** At rest: the set and its count. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /All sections/ }))
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** The set the centre shows: on the blue tint, the name strong. */
export const Current: Story = {
  args: { label: "Unplaced", count: 41, current: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button")).toHaveAttribute(
      "aria-current",
      "true"
    )
  },
}

export const Thousands: Story = {
  args: { count: 2329 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("2,329")).toBeVisible()
  },
}
