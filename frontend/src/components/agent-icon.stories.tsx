import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { AgentIcon } from "./agent-icon"

/** The Agent's twin sparkle (Figma `365:3363`), still and in motion. */
const meta = {
  title: "Foundations/AgentIcon",
  component: AgentIcon,
  args: { className: "size-6" },
  parameters: { width: "fit" },
} satisfies Meta<typeof AgentIcon>

export default meta
type Story = StoryObj<typeof meta>

const running = (canvasElement: HTMLElement) =>
  canvasElement
    .getAnimations({ subtree: true })
    .filter((a) => a.effect?.getComputedTiming().iterations === Infinity)

/** At rest: nothing moves. */
export const Still: Story = {
  play: async ({ canvasElement }) => {
    await expect(running(canvasElement)).toHaveLength(0)
  },
}

/** The Agent works: both stars twinkle until it is done. */
export const Working: Story = {
  args: { state: "working", className: "size-6 text-agent-working" },
  play: async ({ canvasElement }) => {
    await expect(running(canvasElement)).toHaveLength(2)
  },
}

/** Comes into view once, as in the empty chat. */
export const Arrive: Story = {
  args: { state: "arrive" },
  play: async ({ canvasElement }) => {
    await expect(running(canvasElement)).toHaveLength(0)
  },
}
