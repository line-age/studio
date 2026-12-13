import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { StatusWord } from "./status-word"

/** A state's word in its colour (Figma StatusWord, `3:165`). */
const meta = {
  title: "Controls/StatusWord",
  component: StatusWord,
  parameters: { width: "fit" },
} satisfies Meta<typeof StatusWord>

export default meta
type Story = StoryObj<typeof meta>

/** Unknown: the orange word with a dotted underline. */
export const Unknown: Story = {
  args: { kind: "unknown" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}

/** Cited: the green word. */
export const Cited: Story = { args: { kind: "cited" } }

/** Proposed: the purple word. */
export const Proposed: Story = { args: { kind: "proposed" } }

/** Other words in the Unknown mark, as a pipeline with no name. */
export const UnknownName: Story = {
  name: "Unknown name",
  args: { kind: "unknown", children: "Unknown name" },
}
