import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { COLOUR_BY } from "@/test/widget-examples"
import { LegendBlock } from "./legend-block"

const block = COLOUR_BY.blocks[0] as Extract<WidgetBlock, { kind: "legend" }>

/** What each colour on the map means. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Legend",
  component: LegendBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof LegendBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}
