import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"
import { PER_STATE } from "@/test/widget-examples"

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
