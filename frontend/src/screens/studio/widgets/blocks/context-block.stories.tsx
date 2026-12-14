import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { CONTEXT } from "@/test/widget-examples"
import { ContextBlock } from "./context-block"

const block = CONTEXT.blocks[0] as Extract<WidgetBlock, { kind: "context" }>

/** What goes with the next question. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Context",
  component: ContextBlock,
  parameters: { width: "chat" },
  args: { block, onRemove: fn(), onPick: fn() },
} satisfies Meta<typeof ContextBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Pick on the map" })
    )
    await expect(args.onPick).toHaveBeenCalledOnce()
  },
}

/** Read again later: nothing to take off or pick, so no buttons. */
export const ReadOnly: Story = {
  name: "Read only",
  args: { onRemove: undefined, onPick: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
