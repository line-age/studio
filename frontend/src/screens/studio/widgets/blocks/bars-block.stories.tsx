import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"
import { PER_DIAMETER, PER_STATE } from "@/test/widget-examples"
import { atWidgetWidth, widthsIn } from "@/test/widget-width"

import { BarsBlock } from "./bars-block"

const block = PER_STATE.blocks[0] as Extract<WidgetBlock, { kind: "bars" }>

/** Compare groups; a click on a bar picks its sections. Invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Bars",
  component: BarsBlock,
  parameters: { width: "chat" },
  args: { block, onPick: fn() },
} satisfies Meta<typeof BarsBlock>

export default meta
type Story = StoryObj<typeof meta>

/** Across: a click picks the group by its label; Unknown by its word. */
export const Across: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^Texas/ }))
    await expect(args.onPick).toHaveBeenCalledWith("Texas")
    await userEvent.click(canvas.getByRole("button", { name: /^Unknown/ }))
    await expect(args.onPick).toHaveBeenCalledWith("Unknown")
  },
}

/** Across with no Unknown group: no orange bar. */
export const AcrossAllKnown: Story = {
  name: "Across, all known",
  args: {
    block: { ...block, rows: block.rows.filter((r) => r.label !== null) },
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: /^Unknown/ })).toBeNull()
  },
}

/** Upright: each number stands on its bar; a click picks the group. */
export const Upright: Story = {
  args: { block: PER_DIAMETER.blocks[0] as typeof block },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: /^16 in/ }))
    await expect(args.onPick).toHaveBeenCalledWith("16 in")
    await userEvent.hover(canvas.getByRole("button", { name: /Unknown/ }))
    await userEvent.click(canvas.getByRole("button", { name: /Unknown/ }))
    await expect(args.onPick).toHaveBeenCalledWith("Unknown")
  },
}

/** Asked to stand, but a name is too long to fit under its bar: they lie down. */
export const UprightLongNames: Story = {
  name: "Upright, long names lie down",
  args: { block: { ...block, direction: "up" } },
}

/** Arriving: the bars rise from the foot, 30 ms apart. */
export const UprightArriving: Story = {
  name: "Upright, arriving",
  args: { block: PER_DIAMETER.blocks[0] as typeof block, arrive: true },
}

/**
 * Pointing at a bar shows the stock tooltip with its number and unit, and
 * says which groups it stands for, so the map lights their sections.
 */
export const Pointing: Story = {
  args: { block: PER_DIAMETER.blocks[0] as typeof block, onPoint: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.hover(canvas.getByRole("button", { name: /^16 in/ }))
    const tip = await canvas.findByTestId("chart-tooltip")
    await expect(tip).toHaveTextContent("16 in")
    await expect(tip).toHaveTextContent("612")
    await expect(args.onPoint).toHaveBeenLastCalledWith(["16 in"])
    // It fades in after 150 ms, so passing over the chart does not flicker.
    await waitFor(() => expect(tip).toBeVisible())
    await userEvent.unhover(canvas.getByRole("button", { name: /^16 in/ }))
    await userEvent.hover(canvas.getByRole("button", { name: /^Unknown/ }))
    const unknown = canvas.getByTestId("chart-tooltip")
    await expect(unknown).toHaveTextContent(/^Unknown/)
    await expect(unknown).toHaveTextContent("412")
  },
}

/**
 * Past seven groups the rest fold into "n others", Unknown still its own bar,
 * last; a click on "n others" gives every group it stands for.
 */
export const Folded: Story = {
  args: {
    block: {
      ...block,
      rows: [
        ...block.rows.filter((r) => r.label !== null),
        { label: "Iowa", value: 90 },
        { label: null, value: 220 },
      ],
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    const bars = canvas.getAllByRole("button")
    await expect(bars).toHaveLength(7)
    await expect(bars.at(-1)).toHaveTextContent("Unknown")
    await userEvent.click(canvas.getByRole("button", { name: /^3 others/ }))
    await expect(args.onPick).toHaveBeenCalledWith("3 others", [
      "Missouri",
      "Nebraska",
      "Iowa",
    ])
  },
}

/**
 * The bar picked keeps a quiet mark, its name strong, while its sections
 * stay selected; the others read as before.
 */
export const Picked: Story = {
  args: { isPicked: (keys) => keys.length === 1 && keys[0] === "Texas" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: /^Texas/ })
    ).toHaveAttribute("aria-current", "true")
    await expect(
      canvas.getByRole("button", { name: /^Kansas/ })
    ).not.toHaveAttribute("aria-current")
  },
}

/** Twelve invented groups and Unknown: more than fit in a narrow chat. */
const MANY = {
  ...block,
  direction: "up" as const,
  rows: [
    ...Array.from({ length: 12 }, (_, i) => ({
      label: `G${i + 1}`,
      value: 120 - i * 8,
    })),
    { label: null, value: 40 },
  ],
}

/** Upright in the chat at its narrowest: seven bars, the rest folded. */
export const UprightNarrow: Story = {
  name: "Upright, narrow",
  decorators: [atWidgetWidth("narrow")],
  args: { block: MANY },
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getAllByRole("button")).toHaveLength(7))
    await expect(
      canvas.getByRole("button", { name: /^7 others/ })
    ).toBeVisible()
  },
}

/** Upright in a widened chat: the bars spread across it and ten fit. */
export const UprightWide: Story = {
  name: "Upright, wide",
  decorators: [atWidgetWidth("wide")],
  parameters: { width: "chat-wide" },
  args: { block: MANY },
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => expect(canvas.getAllByRole("button")).toHaveLength(10))
    await expect(
      canvas.getByRole("button", { name: /^4 others/ })
    ).toBeVisible()
    const bars = canvas.getAllByRole("list")[0]
    const { frame, part } = widthsIn(canvasElement, bars)
    await expect(part / frame).toBeGreaterThan(0.9)
  },
}

/** The longest bar across, drawn in its row. */
const longest = (canvasElement: HTMLElement) =>
  Math.max(
    ...[...canvasElement.querySelectorAll("button [aria-hidden] > span")].map(
      (bar) => bar.getBoundingClientRect().width
    )
  )

/** Across in the chat at its narrowest: the names keep their room. */
export const AcrossNarrow: Story = {
  name: "Across, narrow",
  decorators: [atWidgetWidth("narrow")],
  play: async ({ canvasElement }) => {
    await waitFor(async () => {
      const frame = widthsIn(canvasElement, canvasElement).frame
      await expect(longest(canvasElement)).toBeLessThan(frame * 0.6)
    })
  },
}

/** Across in a widened chat: the bars grow longer with it. */
export const AcrossWide: Story = {
  name: "Across, wide",
  decorators: [atWidgetWidth("wide")],
  parameters: { width: "chat-wide" },
  play: async ({ canvasElement }) => {
    await waitFor(async () => {
      await expect(longest(canvasElement)).toBeGreaterThan(260)
    })
  },
}
