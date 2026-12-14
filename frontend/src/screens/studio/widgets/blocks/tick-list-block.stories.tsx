import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { PLACES } from "@/test/widget-examples"
import { TickListBlock } from "./tick-list-block"

const block = PLACES.blocks[0] as Extract<WidgetBlock, { kind: "ticks" }>

/** Rows to tick: the places a search will use. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/TickList",
  component: TickListBlock,
  parameters: { width: "chat" },
  args: { block, onTick: fn() },
} satisfies Meta<typeof TickListBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("checkbox", { name: /Orrin/ }))
    await expect(args.onTick).toHaveBeenCalledWith("p2", false)
  },
}

/** A row with no note, and the box ticked by a press. */
export const NoNote: Story = {
  name: "Without notes",
  args: {
    block: {
      ...block,
      items: block.items.map((item) => ({ ...item, note: undefined })),
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.queryByText("west end")).toBeNull()
    await userEvent.click(
      canvas.getByRole("checkbox", { name: /Cedar County/ })
    )
    await expect(args.onTick).toHaveBeenCalledWith("p4", true)
  },
}
