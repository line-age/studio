import type { Decorator, Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { Widget } from "./widget"
import { WidgetBlocks } from "./widget-blocks"

/**
 * Widgets show any data (the owner, 2026-12-15: "model designs, code fills"):
 * the model picks the block, the grouping, the columns and the title. Each
 * story feeds the blocks groups no board was drawn for, at the chat's 320
 * and at the widget's cap, 560, and checks nothing runs out of the frame.
 * Invented data.
 */
const meta = {
  title: "Studio/Agent/Widgets/Any data",
  component: WidgetBlocks,
  parameters: { width: "chat" },
  args: { blocks: [] },
  render: (args) => (
    <Widget
      spec={{
        tool: "count",
        title: "Lines per voltage, owner and named line, as asked",
        meta: { kind: "switch", options: ["Chart", "Table"], chosen: "Chart" },
        source: "From store · every line",
        undo: false,
        actions: [],
      }}
    >
      <WidgetBlocks {...args} />
    </Widget>
  ),
} satisfies Meta<typeof WidgetBlocks>

export default meta
type Story = StoryObj<typeof meta>

/** The widget in a frame of one width, in px: the chat's narrow 320, or the 560 cap. */
const at =
  (px: 320 | 560): Decorator =>
  (Story) => (
    <div data-testid="frame" className={px === 320 ? "w-80" : "w-140"}>
      <Story />
    </div>
  )

/** Nothing inside the widget is drawn past its frame's right edge. */
async function fitsIn(canvasElement: HTMLElement) {
  const frame = canvasElement.querySelector('[data-testid="frame"]')
  const right = frame?.getBoundingClientRect().right ?? 0
  const widget = canvasElement.querySelector("section")
  await expect(widget?.getBoundingClientRect().right).toBeLessThanOrEqual(
    right + 0.5
  )
  // Every part inside keeps within the widget, which clips nothing it needs.
  const past = [...(widget?.querySelectorAll("*") ?? [])].filter(
    (el) =>
      el.getBoundingClientRect().width > 0 &&
      !el.closest("[data-testid='chart-tooltip']") &&
      el.getBoundingClientRect().right > right + 0.5
  )
  await expect(past.map((el) => el.outerHTML.slice(0, 80))).toEqual([])
}

const byVoltage: WidgetBlock = {
  kind: "bars",
  direction: "up",
  unit: "Lines",
  group: "Voltage",
  rows: [
    { label: "765 kV", value: 4 },
    { label: "345 kV", value: 12 },
    { label: "230 kV", value: 30 },
    { label: "115 kV", value: 22 },
    { label: null, value: 4 },
  ],
}

const longOwners: WidgetBlock = {
  kind: "bars",
  direction: "up",
  unit: "Lines",
  group: "Owner",
  rows: [
    { label: "Northern Interconnect Transmission Co.", value: 7 },
    { label: "Ridge Power and Light of the Upper Valley", value: 5 },
    { label: "Ash", value: 2 },
    { label: null, value: 3 },
  ],
}

const byOwner: WidgetBlock = {
  kind: "donut",
  total: "46 lines",
  unit: "Lines",
  group: "Owner",
  parts: [
    {
      label: "Ridge Power and Light of the Upper Valley",
      value: 20,
      state: "other",
    },
    { label: "Valley Electric", value: 14, state: "other" },
    { label: "Lake Grid", value: 8, state: "other" },
    { label: "Unknown", value: 4, state: "unknown" },
  ],
}

const namedLines: WidgetBlock = {
  kind: "table",
  // words: a table of the network's named lines, as the model may ask
  columns: ["Pipeline", "Owner of the line as cited", "Sections", "Length"],
  rows: [
    [
      "North line from Alder by way of Birch and Cedar",
      "Alder Gas Co.",
      "3",
      "42 km",
    ],
    ["South line", null, "1", "9 km"],
    [null, "Yew Fuel Co.", "12", "1,204 km"],
  ],
}

/** Upright bars of an electric network's voltages, Unknown last. */
export const VoltagesAt320: Story = {
  name: "Voltages, 320",
  decorators: [at(320)],
  args: { blocks: [byVoltage] },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("button", { name: /^765 kV/ })).toBeVisible()
    await fitsIn(canvasElement)
  },
}

/** The same at the cap. */
export const VoltagesAt560: Story = {
  name: "Voltages, 560",
  decorators: [at(560)],
  args: { blocks: [byVoltage] },
  play: async ({ canvasElement }) => fitsIn(canvasElement),
}

/** Names too long to stand under a bar lay the bars down. */
export const LongNamesAt320: Story = {
  name: "Long names, 320",
  decorators: [at(320)],
  args: { blocks: [longOwners] },
  play: async ({ canvas, canvasElement }) => {
    await expect(
      canvas.getByRole("button", { name: /^Northern Interconnect/ })
    ).toBeVisible()
    await fitsIn(canvasElement)
  },
}

/** A donut of owners: each its own colour, the long name cut, not spilled. */
export const OwnersAt320: Story = {
  name: "Owners donut, 320",
  decorators: [at(320)],
  args: { blocks: [byOwner] },
  play: async ({ canvasElement }) => fitsIn(canvasElement),
}

/** The donut at the cap, its legend beside it. */
export const OwnersAt560: Story = {
  name: "Owners donut, 560",
  decorators: [at(560)],
  args: { blocks: [byOwner] },
  play: async ({ canvasElement }) => fitsIn(canvasElement),
}

/** Four columns of named lines, long cells cut to the column. */
export const NamedLinesAt320: Story = {
  name: "Named lines table, 320",
  decorators: [at(320)],
  args: { blocks: [namedLines] },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByRole("columnheader")).toHaveLength(4)
    await fitsIn(canvasElement)
  },
}

/** The table at the cap. */
export const NamedLinesAt560: Story = {
  name: "Named lines table, 560",
  decorators: [at(560)],
  args: { blocks: [namedLines] },
  play: async ({ canvasElement }) => fitsIn(canvasElement),
}

/** One group, one bar. */
export const OneGroup: Story = {
  name: "One group",
  decorators: [at(320)],
  args: { blocks: [{ ...byVoltage, rows: [{ label: "115 kV", value: 3 }] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button")).toHaveLength(1)
  },
}

/** No group at all: the chart says so. */
export const NoGroup: Story = {
  name: "No group",
  decorators: [at(320)],
  args: { blocks: [{ ...byVoltage, rows: [] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Nothing to show.")).toBeVisible()
  },
}

/** Two charts in one widget, at 320: each whole, one under the other. */
export const TwoBlocksAt320: Story = {
  name: "Two blocks, 320",
  decorators: [at(320)],
  args: { blocks: [byVoltage, namedLines] },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("table")).toBeVisible()
    await fitsIn(canvasElement)
  },
}

/** Two charts as their tables (the head's Table), at 560. */
export const TwoTablesAt560: Story = {
  name: "Two charts as tables, 560",
  decorators: [at(560)],
  args: { blocks: [byVoltage, byOwner], asTable: true },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getAllByRole("table")).toHaveLength(2)
    await fitsIn(canvasElement)
  },
}
