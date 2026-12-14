import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { PER_DIAMETER, SECTION_FACTS } from "@/test/widget-examples"

import { AgentWidget } from "./agent-widget"

/**
 * A widget the Agent sent, as the chat draws it (Figma `115:1700`): its
 * blocks, the head's Chart | Table switch, no action until its tool wires one.
 * Invented data.
 */
const meta = {
  title: "Studio/Agent/AgentWidget",
  component: AgentWidget,
  parameters: { width: "chat" },
  args: { spec: PER_DIAMETER },
} satisfies Meta<typeof AgentWidget>

export default meta
type Story = StoryObj<typeof meta>

/** A chart: the switch shows its numbers as a table, and back. */
export const Chart: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.queryByRole("button", { name: "Select 612" })
    ).toBeNull()
    await userEvent.click(canvas.getByRole("radio", { name: "Table" }))
    await expect(canvas.getByRole("table")).toBeVisible()
    await userEvent.click(canvas.getByRole("radio", { name: "Chart" }))
    await expect(canvas.queryByRole("table")).toBeNull()
  },
}

/** A section's facts: no switch, the blocks and where they came from. */
export const Facts: Story = {
  args: { spec: SECTION_FACTS },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(SECTION_FACTS.source)).toBeVisible()
    await expect(canvas.queryByRole("radiogroup")).toBeNull()
  },
}
