import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Button } from "./ui/button"
import { PanelFooter } from "./panel-footer"

/** Quiet summary line at the foot of a panel (Figma `PanelFooter`, `80:503`). */
const meta = {
  title: "Parts/PanelFooter",
  component: PanelFooter,
  args: { children: "42 sections" },
} satisfies Meta<typeof PanelFooter>

export default meta
type Story = StoryObj<typeof meta>

/** A quiet count. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("42 sections")).toBeVisible()
  },
}

/** With an action, as the Filters panel ends with "Show n sections". */
export const WithAction: Story = {
  name: "With action",
  args: {
    className: "justify-end",
    children: <Button size="sm">Show 37 sections</Button>,
  },
}
