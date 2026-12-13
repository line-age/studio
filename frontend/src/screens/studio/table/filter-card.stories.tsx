import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Button } from "@/components/ui/button"

import { FilterCard } from "./filter-card"

/** The filter opened from the table's bar (Figma FilterCard, `13:1340`). */
const meta = {
  title: "Studio/Table/FilterCard",
  component: FilterCard,
  parameters: { width: "chat-wide" },
  args: {
    shown: 128,
    total: 128,
    foot: (
      <Button variant="ghost" size="xs">
        Add filter
      </Button>
    ),
  },
} satisfies Meta<typeof FilterCard>

export default meta
type Story = StoryObj<typeof meta>

/** No row yet (FilterCard / empty): what a filter does. */
export const Empty: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/No filters yet/)).toBeVisible()
    await expect(canvas.queryByRole("button", { name: "Reset" })).toBeNull()
  },
}

/** Rows on: the count and Reset. */
export const WithRows: Story = {
  name: "With rows",
  args: {
    shown: 9,
    onReset: fn(),
    children: <p className="type-label">Where Owner is Harlow Gas Co.</p>,
  },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByText("9 of 128 sections")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Reset" }))
    await expect(args.onReset).toHaveBeenCalled()
  },
}
