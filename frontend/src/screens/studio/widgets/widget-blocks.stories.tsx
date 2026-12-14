import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Widget } from "./widget"
import { WidgetBlocks } from "./widget-blocks"
import { OWNED_BY, SECTION_FACTS } from "@/test/widget-examples"

/**
 * A widget's blocks drawn from what a tool names (Figma `115:1700`). Two
 * blocks in one widget: data nobody designed for still draws. Invented.
 */
const meta = {
  title: "Studio/Agent/Widgets/WidgetBlocks",
  component: WidgetBlocks,
  parameters: { width: "chat" },
  args: { blocks: [...SECTION_FACTS.blocks, ...OWNED_BY.blocks] },
  render: (args) => (
    <Widget
      spec={{
        tool: "store",
        title: "Pell Creek to Orrin, and the rest of its owner's",
        meta: { kind: "count", text: "612" },
        source: "From store",
        undo: false,
        actions: [],
      }}
    >
      <WidgetBlocks {...args} />
    </Widget>
  ),
} satisfies Meta<typeof WidgetBlocks>

export default meta
type Story = StoryObj<typeof meta>

/** Data nobody designed for: facts and a table in one widget. */
export const TwoBlocks: Story = {
  name: "Two blocks",
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("table")).toBeVisible()
    await expect(canvas.getByText("Harlow to Dunmere trunk")).toBeVisible()
  },
}
