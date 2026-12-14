import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { OWNED_BY } from "@/test/widget-examples"
import { TableBlock } from "./table-block"

const block = OWNED_BY.blocks[0] as Extract<WidgetBlock, { kind: "table" }>

/** A short table from the table's own cells. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Table",
  component: TableBlock,
  parameters: { width: "chat" },
  args: { block, onShowAll: fn() },
} satisfies Meta<typeof TableBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("row")).toHaveLength(6)
  },
}
