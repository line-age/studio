import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { COLOUR_A_SET } from "@/test/widget-examples"
import { SetColourBlock } from "./set-colour-block"

const block = COLOUR_A_SET.blocks[0] as Extract<
  WidgetBlock,
  { kind: "set-colour" }
>

/** One set in a colour of its own (not decided by the owner). Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/SetColour",
  component: SetColourBlock,
  parameters: { width: "chat" },
  args: { block, onColour: fn(), onFade: fn() },
} satisfies Meta<typeof SetColourBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("switch", { name: "Fade every other line" })
    )
    await expect(args.onFade).toHaveBeenCalledWith(false)
  },
}

/** No note under the switch; choosing a colour says which. */
export const NoNote: Story = {
  name: "Without a note",
  args: { block: { ...block, note: undefined } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "Deep blue" }))
    await expect(args.onColour).toHaveBeenCalledWith("chart-2")
  },
}
