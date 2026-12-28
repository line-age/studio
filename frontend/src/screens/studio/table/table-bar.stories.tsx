import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { Button } from "@/components/ui/button"

import { SearchField } from "./search-field"
import { TableBar } from "./table-bar"
import { CloseTable } from "./table-frame"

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

/** Sections are selected: their count, Edit and Clear stand in for the choice. */
export const SectionsSelected: Story = {
  name: "Sections selected",
  args: {
    selected: 12,
    chosen: "Pipeline is Harlow to Dunmere trunk",
    onEdit: fn(),
    onClear: fn(),
  },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByText("12 selected")).toBeVisible()
    await expect(canvas.queryByText(/^Pipeline is/)).toBeNull()
    await userEvent.click(canvas.getByRole("button", { name: "Edit" }))
    await expect(args.onEdit).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole("button", { name: "Clear" }))
    await expect(args.onClear).toHaveBeenCalled()
  },
}

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="w-76">
        <Story />
      </div>
    ),
  ],
  args: {
    shown: 1204,
    total: 2329,
    children: (
      <>
        <Button variant="ghost">
          <Icon name="filter" />
          <span className="sr-only @lg/table-bar:not-sr-only">Filter</span>
        </Button>
        <SearchField value="" onChange={fn()} onClose={fn()} />
        <CloseTable onClose={fn()} />
      </>
    ),
  },
  play: async ({ canvas }) => {
    const bar = canvas.getByRole("heading", { name: "Sections" }).parentElement
    const close = canvas.getByRole("button", { name: "Close the table" })
    await expect(close.getBoundingClientRect().right).toBeLessThanOrEqual(
      bar?.getBoundingClientRect().right ?? 0
    )
    await expect(
      canvas.getByRole("searchbox").getBoundingClientRect().width
    ).toBeGreaterThan(60)
  },
}
