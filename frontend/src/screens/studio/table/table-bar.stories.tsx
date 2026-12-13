import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"

import { TableBar } from "./table-bar"

/** The table's bar (Figma TableBar, `6:305`): count, choice, actions. */
const meta = {
  title: "Studio/Table/TableBar",
  component: TableBar,
  parameters: { width: "map" },
  args: {
    shown: 5,
    total: 128,
    onRemoveChosen: fn(),
    children: (
      <Button variant="ghost">
        <Icon name="filter" />
        Filter
      </Button>
    ),
  },
} satisfies Meta<typeof TableBar>

export default meta
type Story = StoryObj<typeof meta>

/** On All sections: the count alone, no chip. */
export const AllSections: Story = {
  name: "All sections",
  args: { shown: 128 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("128 of 128")).toBeVisible()
  },
}

/** Filtered by the left list: its choice is a chip that can be taken off. */
export const FilteredByTheLeftList: Story = {
  name: "Filtered by the left list",
  args: { chosen: "Pipeline is Harlow to Dunmere trunk" },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByText("5 of 128")).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", {
        name: "Show all sections, not only Pipeline is Harlow to Dunmere trunk",
      })
    )
    await expect(args.onRemoveChosen).toHaveBeenCalled()
  },
}
