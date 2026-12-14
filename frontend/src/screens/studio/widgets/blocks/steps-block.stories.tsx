import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { HELP_STEPS } from "@/test/widget-examples"
import { StepsBlock } from "./steps-block"

const block = HELP_STEPS.blocks[0] as Extract<WidgetBlock, { kind: "steps" }>

/** Numbered sentences. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Steps",
  component: StepsBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof StepsBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3)
  },
}
