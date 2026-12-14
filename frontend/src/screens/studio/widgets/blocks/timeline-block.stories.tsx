import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { FACT_HISTORY } from "@/test/widget-examples"
import { TimelineBlock } from "./timeline-block"

const block = FACT_HISTORY.blocks[0] as Extract<
  WidgetBlock,
  { kind: "timeline" }
>

/** Who changed a fact, newest first, and what holds now. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Timeline",
  component: TimelineBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof TimelineBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Holds now")).toBeVisible()
  },
}
