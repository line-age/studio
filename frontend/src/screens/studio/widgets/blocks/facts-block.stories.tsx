import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { SECTION_FACTS } from "@/test/widget-examples"
import { FactsBlock } from "./facts-block"

const block = SECTION_FACTS.blocks[0] as Extract<WidgetBlock, { kind: "facts" }>

/** One section's facts; Unknown is the word. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Facts",
  component: FactsBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof FactsBlock>

export default meta
type Story = StoryObj<typeof meta>

/**
 * As the redesign file draws it: two facts Unknown, each source count at
 * its row's end, and how many facts are Cited, Proposed and Unknown.
 */
export const Default: Story = {
  play: async ({ canvas }) => {
    // Two rows, and the Unknown of the count under them.
    await expect(canvas.getAllByText("Unknown")).toHaveLength(3)
    await expect(canvas.getByText("worked out")).toBeVisible()
    await expect(canvas.getByText("Cited")).toBeVisible()
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}

/** A block with no count of states: only the rows. */
export const RowsOnly: Story = {
  name: "Rows only",
  args: { block: { ...block, summary: null } },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText("Unknown")).toHaveLength(2)
    await expect(canvas.queryByText("Cited")).toBeNull()
  },
}
