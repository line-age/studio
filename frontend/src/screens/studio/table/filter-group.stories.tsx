import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { FilterGroup } from "./filter-group"

/** Rows of which any one is enough (Figma FilterGroup, `20:1928`). */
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
  },
} satisfies Meta<typeof FilterGroup>

export default meta
type Story = StoryObj<typeof meta>

/** Two rows the Agent made, on the band. */
export const TwoRows: Story = {
  name: "Two rows",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("any of these")).toBeVisible()
  },
}
