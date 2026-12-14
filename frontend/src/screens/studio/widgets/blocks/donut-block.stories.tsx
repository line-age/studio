import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"
import { HOW_MUCH_KNOWN } from "@/test/widget-examples"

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
    await waitFor(() => expect(canvas.getByText("cited · 71%")).toBeVisible())
    await userEvent.hover(canvas.getByRole("button", { name: /Proposed/ }))
    await expect(canvas.getByText("proposed · 12%")).toBeVisible()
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
