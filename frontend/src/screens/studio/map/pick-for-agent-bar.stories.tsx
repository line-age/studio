import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { useStudio } from "../studio-store"
import { PickForAgentBar } from "./pick-for-agent-bar"

/**
 * While sections are picked on the map for the question (Figma `122:291`):
 * where the selection bar stands, what a click does, how many the question
 * carries, and Done. Shown inside a strip of map.
 */
const meta = {
  title: "Studio/Map/PickForAgentBar",
  component: PickForAgentBar,
  args: { count: 2 },
  parameters: { width: "chat-wide" },
  decorators: [
    (Story) => (
      <div className="bg-surface-map relative h-16">
        <Story />
      </div>
    ),
  ],
  beforeEach: () => {
    useStudio.setState({ agentPicking: true })
  },
} satisfies Meta<typeof PickForAgentBar>

export default meta
type Story = StoryObj<typeof meta>

/** Two sections on the question; Done ends the picking. */
export const Picking: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent("2 on it")
    await userEvent.click(canvas.getByRole("button", { name: "Done" }))
    await expect(useStudio.getState().agentPicking).toBe(false)
  },
}

/** Nothing on the question yet. */
export const NothingYet: Story = {
  name: "Nothing yet",
  args: { count: 0 },
}
