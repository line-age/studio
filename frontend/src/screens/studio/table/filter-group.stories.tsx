import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Button } from "@/components/ui/button"

import { FilterGroup } from "./filter-group"

/** Rows of which any one is enough (Figma FilterGroup, `13:1301`). */
const meta = {
  title: "Studio/Table/FilterGroup",
  component: FilterGroup,
  parameters: { width: "chat-wide" },
  args: {
    children: (
      <>
        <p className="type-label">Owner is Harlow Gas Co.</p>
        <p className="type-label">Or Owner is Unknown</p>
      </>
    ),
    add: (
      <Button variant="ghost" size="xs">
        Add to the group
      </Button>
    ),
  },
} satisfies Meta<typeof FilterGroup>

export default meta
type Story = StoryObj<typeof meta>

/** Two rows on the band, and the way to add a third. */
export const TwoRows: Story = {
  name: "Two rows",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("And any of these")).toBeVisible()
  },
}
