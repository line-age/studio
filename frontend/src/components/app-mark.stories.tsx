import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { AppMark } from "./app-mark"

/**
 * The app's mark: an L with two earlier editions behind it (logo canvas,
 * board A). Shown on its blue tile, as the top bar and sign-in card show it;
 * the moving states are the Agent's (boards H and I).
 */
const meta = {
  title: "Parts/AppMark",
  component: AppMark,
  args: { className: "size-16" },
} satisfies Meta<typeof AppMark>

export default meta
type Story = StoryObj<typeof meta>

/** On its blue tile, as the top bar and the sign-in card show it. */
const onTile: NonNullable<Story["decorators"]> = [
  (Story) => (
    <span className="inline-flex rounded-xl bg-primary text-primary-foreground">
      <Story />
    </span>
  ),
]

/** The mark at rest, as everywhere but where the Agent works. Nothing a screen reader reads. */
export const Still: Story = {
  decorators: onTile,
  play: async ({ canvasElement }) => {
    const mark = canvasElement.querySelector("svg")
    await expect(mark).toHaveAttribute("aria-hidden", "true")
    await expect(mark?.querySelectorAll("path")).toHaveLength(3)
  },
}

/** While the Agent reads: the editions light one after another, latest first. */
export const Thinking: Story = {
  args: { state: "thinking" },
  decorators: onTile,
}

/** While cite searches: each line is traced from its start. */
export const Searching: Story = {
  args: { state: "searching" },
  decorators: onTile,
}

/** The empty chat: the lines settle into place once. */
export const Settle: Story = { args: { state: "settle" }, decorators: onTile }

/** Signing in: the network grows, earliest edition first, once. */
export const Grow: Story = { args: { state: "grow" }, decorators: onTile }

/** Among icons (the rail, a step line): cropped, with the icon set's stroke. */
export const AsIcon: Story = {
  args: { fit: "icon", className: "size-4.5" },
  decorators: [
    (Story) => (
      <span className="inline-flex p-2 text-foreground">
        <Story />
      </span>
    ),
  ],
}

/** The Agent's purple, where the mark stands for the Agent at work. */
export const Agent: Story = {
  args: { state: "thinking", fit: "icon", className: "size-6" },
  decorators: [
    (Story) => (
      <span className="inline-flex rounded-md bg-state-ai-subtle p-1 text-state-ai-foreground">
        <Story />
      </span>
    ),
  ],
}
