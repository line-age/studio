import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Hint } from "./hint"

/** A quiet line that explains scope or keys (Figma `Hint`, `80:401`). */
const meta = {
  title: "Parts/Hint",
  component: Hint,
  args: {
    children:
      "Select a row in the list, or a section on the map, to see its sections and which of their claims are cited.",
  },
} satisfies Meta<typeof Hint>

export default meta
type Story = StoryObj<typeof meta>

/** A sentence that wraps at the panel's width. */
export const Default: Story = {
  parameters: { width: "panel-right" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Select a row/)).toBeVisible()
  },
}

/** The small italic note under a date field. */
export const Small: Story = {
  args: { className: "type-ui-xs italic", children: "Originally: by 1931" },
}
