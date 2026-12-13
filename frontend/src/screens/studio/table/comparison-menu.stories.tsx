import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { FilterField } from "./filter-field"
import { ComparisonMenu } from "./comparison-menu"
import { comparisonsFor } from "./filter-facts"

/** How a row compares (Figma ComparisonMenu, `13:1144`). */
const meta = {
  title: "Studio/Table/ComparisonMenu",
  component: ComparisonMenu,
  args: {
    trigger: <FilterField>is any of</FilterField>,
    groups: comparisonsFor("text"),
    chosen: "any-of",
    onPick: fn(),
  },
} satisfies Meta<typeof ComparisonMenu>

export default meta
type Story = StoryObj<typeof meta>

/** A text fact: Text, then Every fact; the chosen one ticked. */
export const TextFact: Story = {
  name: "Text fact",
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "is any of" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "is Unknown" })
    )
    await expect(args.onPick).toHaveBeenCalledWith("unknown")
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}

/** A number: is between, at least, at most. */
export const NumberFact: Story = {
  name: "Number fact",
  args: {
    trigger: <FilterField>is between</FilterField>,
    groups: comparisonsFor("number"),
    chosen: "between",
  },
}
