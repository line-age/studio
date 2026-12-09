import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { GroupLabel } from "./group-label"

/** The label above a group of controls in a panel (Figma `GroupLabel`, `80:406`). */
const meta = {
  title: "Parts/GroupLabel",
  component: GroupLabel,
  args: { children: "State" },
} satisfies Meta<typeof GroupLabel>

export default meta
type Story = StoryObj<typeof meta>

/** Above a filter group. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "State" })).toBeVisible()
  },
}
