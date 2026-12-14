import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { FILTER } from "@/test/widget-examples"
import { ConditionsBlock } from "./conditions-block"

const block = FILTER.blocks[0] as Extract<WidgetBlock, { kind: "conditions" }>

/** A filter's conditions, removable, with how many pass. Inside a widget's body; invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Conditions",
  component: ConditionsBlock,
  parameters: { width: "chat" },
  args: { block, onRemove: fn(), onAdd: fn() },
} satisfies Meta<typeof ConditionsBlock>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", {
        name: "Remove Place crosses Arkansas River",
      })
    )
    await expect(args.onRemove).toHaveBeenCalledWith(1)
  },
}

/** Read again later: no remove, no add; an empty set draws no bar width. */
export const ReadOnlyNothingPasses: Story = {
  name: "Read only, nothing passes",
  args: {
    block: { ...block, shown: 0, of: 0, note: undefined },
    onRemove: undefined,
    onAdd: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
    await expect(canvas.getByText("0 of 0 sections")).toBeVisible()
  },
}
