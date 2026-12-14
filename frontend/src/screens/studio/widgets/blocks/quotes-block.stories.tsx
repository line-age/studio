import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { JOURNALS } from "@/test/widget-examples"
import { QuotesBlock } from "./quotes-block"

const block = JOURNALS.blocks[0] as Extract<WidgetBlock, { kind: "quotes" }>

/** The words searched for and the best passages. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Quotes",
  component: QuotesBlock,
  parameters: { width: "chat" },
  args: { block, onRemoveTerm: fn() },
} satisfies Meta<typeof QuotesBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove “gas line”" })
    )
    await expect(args.onRemoveTerm).toHaveBeenCalledWith("gas line")
  },
}

/** Read again later: the searched words cannot be taken off. */
export const ReadOnly: Story = {
  name: "Read only",
  args: { onRemoveTerm: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
