import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"
import { HOW_MUCH_KNOWN } from "@/test/widget-examples"
import { atWidgetWidth } from "@/test/widget-width"

import { DonutBlock } from "./donut-block"

const block = HOW_MUCH_KNOWN.blocks[0] as Extract<
  WidgetBlock,
  { kind: "donut" }
>

/** Parts of one whole; each state colour with its word. Invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Donut",
  component: DonutBlock,
  parameters: { width: "chat" },
  args: { block, onPick: fn() },
} satisfies Meta<typeof DonutBlock>

export default meta
type Story = StoryObj<typeof meta>

/** Pointing at a part names it in the middle; a click picks it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await waitFor(() =>
      expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
        "cited · 71%"
      )
    )
    await userEvent.hover(canvas.getByRole("button", { name: /Proposed/ }))
    await expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
      "proposed · 12%"
    )
    await userEvent.click(canvas.getByRole("button", { name: /Proposed/ }))
    await expect(args.onPick).toHaveBeenCalledWith("Proposed")
  },
}

/** Unknown sent first is still drawn last, and a part that is not a state is grey. */
export const UnknownFirst: Story = {
  name: "Unknown sent first",
  args: {
    block: {
      kind: "donut",
      total: "60 sections",
      parts: [
        { label: "Unknown", value: 20, state: "unknown" },
        { label: "In a pipeline", value: 30, state: "cited" },
        { label: "In none", value: 10, state: "other" },
      ],
    },
  },
  play: async ({ canvas }) => {
    const parts = canvas.getAllByRole("button")
    await expect(parts.at(-1)).toHaveTextContent("Unknown")
  },
}

/** A part above nothing but under 1% says so, never 0%; pointing tells the map. */
export const ATinyPart: Story = {
  name: "A tiny part",
  args: {
    onPoint: fn(),
    block: {
      kind: "donut",
      total: "2,324 sections",
      parts: [
        { label: "Cited", value: 6, state: "cited" },
        { label: "Unknown", value: 2318, state: "unknown" },
      ],
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
      "cited · under 1%"
    )
    await userEvent.hover(canvas.getByRole("button", { name: /Unknown/ }))
    await expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
      "unknown · over 99%"
    )
    await expect(args.onPoint).toHaveBeenLastCalledWith(["Unknown"])
  },
}

export const OnePart: Story = {
  name: "One part",
  args: {
    block: {
      kind: "donut",
      total: "236 sections",
      parts: [{ label: "Unknown", value: 236, state: "unknown" }],
    },
  },
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    await expect(canvas.getByTestId("donut-middle")).toHaveTextContent(
      "unknown · 100%"
    )
    await expect(canvasElement.querySelectorAll("svg path")).toHaveLength(1)
    await userEvent.click(canvas.getByRole("button", { name: /Unknown/ }))
    await expect(args.onPick).toHaveBeenCalledWith("Unknown")
  },
}

/** Where the legend stands against the ring. */
function legendAgainstRing(canvasElement: HTMLElement) {
  const ring = canvasElement.querySelector("svg")?.getBoundingClientRect()
  const legend = canvasElement.querySelector("ul")?.getBoundingClientRect()
  return { ring, legend }
}

/** In the chat at its narrowest the legend is under the ring. */
export const Narrow: Story = {
  decorators: [atWidgetWidth("narrow")],
  play: async ({ canvasElement }) => {
    const { ring, legend } = legendAgainstRing(canvasElement)
    await expect(legend?.top).toBeGreaterThanOrEqual(ring?.bottom ?? 0)
  },
}

/** In a widened chat the legend stands beside the ring, one part a line. */
export const Wide: Story = {
  decorators: [atWidgetWidth("wide")],
  parameters: { width: "chat-wide" },
  play: async ({ canvasElement }) => {
    const { ring, legend } = legendAgainstRing(canvasElement)
    await expect(legend?.left).toBeGreaterThanOrEqual(ring?.right ?? 0)
    await expect(legend?.top).toBeLessThan(ring?.bottom ?? 0)
  },
}
