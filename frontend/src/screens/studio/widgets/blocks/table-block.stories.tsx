import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { LONG_TABLE, OWNED_BY } from "@/test/widget-examples"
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

/** As the redesign file draws it: the head, five rows and the summary line. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("row")).toHaveLength(7)
  },
}

/** A table of sections: the key column tinted, Unknown as its word and counted under its column. */
export const UnknownCounted: Story = {
  name: "Unknown counted",
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText("Unknown")).toHaveLength(2)
    await expect(canvas.getByText("Unknown: 2")).toBeVisible()
  },
}

/** The numbers behind a chart: the groups counted and every amount summed. */
export const BehindAChart: Story = {
  name: "Behind a chart",
  args: {
    groups: true,
    block: {
      kind: "table",
      columns: ["Group", "Sections"],
      rows: [
        ["16 in", "612"],
        ["12 in", "404"],
        [null, "412"],
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("3 groups")).toBeVisible()
    await expect(canvas.getByText("Sum: 1,428")).toBeVisible()
  },
}

/** More than eight rows: eight, then "Show all", which opens Studio's table. */
export const Long: Story = {
  args: {
    block: LONG_TABLE.blocks[0] as Extract<WidgetBlock, { kind: "table" }>,
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getAllByRole("row")).toHaveLength(10)
    await expect(canvas.getByText("Sum: 1,264 km")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Show all 12" }))
    await expect(args.onShowAll).toHaveBeenCalled()
  },
}
