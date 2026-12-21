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

/** A table of groups whose sections the tool sent: every row but Elm Works picks. */
const GROUPS: Extract<WidgetBlock, { kind: "table" }> = {
  kind: "table",
  columns: ["Owner", "Sections", "Length"],
  rows: [
    ["Alder Gas Co.", "2", "30 km"],
    ["Yew Fuel Co.", "1", "12 km"],
    [null, "1", "8 km"],
    ["Elm Works", "1", "4 km"],
  ],
}

/**
 * Rows picked as bars are: a click anywhere on a row, or its name's button
 * from the keyboard, gives its key (Unknown by its word); a row whose
 * sections were not sent only shows. The picked row keeps a quiet mark.
 */
export const RowsPicked: Story = {
  name: "Rows picked",
  args: {
    block: GROUPS,
    canPick: (key) => key !== "Elm Works",
    onPick: fn(),
    onPoint: fn(),
    isPicked: (keys) => keys[0] === "Yew Fuel Co.",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("cell", { name: "30 km" }))
    await expect(args.onPick).toHaveBeenCalledWith("Alder Gas Co.")
    await expect(args.onPoint).toHaveBeenCalledWith(["Alder Gas Co."])
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    await expect(args.onPick).toHaveBeenCalledWith("Yew Fuel Co.")
    await userEvent.click(canvas.getByRole("button", { name: "Unknown" }))
    await expect(args.onPick).toHaveBeenCalledWith("Unknown")
    await expect(canvas.queryByRole("button", { name: "Elm Works" })).toBeNull()
    await expect(
      canvas.getByRole("button", { name: "Yew Fuel Co." }).closest("tr")
    ).toHaveAttribute("aria-current", "true")
  },
}
