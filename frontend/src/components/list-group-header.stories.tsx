import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ListGroupHeader } from "./list-group-header"

/** Head of a group inside a list, with a count (Figma `ListGroupHeader`, `80:359`). */
const meta = {
  title: "Parts/ListGroupHeader",
  component: ListGroupHeader,
  args: { children: "Proposed pipelines", count: "3" },
  // Token question for Figma: muted-foreground on muted is 4.32:1, under AA
  // 4.5 for 12px text. Reported, not failed, until the owner decides.
  parameters: { a11y: { test: "todo" } },
} satisfies Meta<typeof ListGroupHeader>

export default meta
type Story = StoryObj<typeof meta>

/** A group's name and its count. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed pipelines")).toBeVisible()
    await expect(canvas.getByText("3")).toBeVisible()
  },
}

/** No count. */
export const NoCount: Story = {
  name: "No count",
  args: { children: "Not in a pipeline", count: undefined },
}
