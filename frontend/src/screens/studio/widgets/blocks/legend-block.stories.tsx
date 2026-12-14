import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { COLOUR_BY } from "@/test/widget-examples"
import { LegendBlock } from "./legend-block"

const block = COLOUR_BY.blocks[0] as Extract<WidgetBlock, { kind: "legend" }>

/**
 * What each colour on the map means (Figma `121:105`). Inside the Colour by
 * widget and the map key; invented data.
 */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Legend",
  component: LegendBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof LegendBlock>

export default meta
type Story = StoryObj<typeof meta>

/** By a fact: five groups in the line colours, "n more" in the sixth, Unknown last. */
export const Default: Story = {
  play: async ({ canvas }) => {
    const rows = canvas.getAllByRole("listitem")
    await expect(rows).toHaveLength(7)
    await expect(rows[0]).toHaveTextContent("Harlow Gas612")
    await expect(rows[5]).toHaveTextContent("11 more owners140")
    await expect(rows[6]).toHaveTextContent("Unknown412")
  },
}

/** One set in the colour the person asked for, as the map key shows it. */
export const OneSet: Story = {
  name: "One set",
  args: {
    block: { items: [{ label: "North line", count: 14, colour: "red" }] },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent("North line14")
  },
}
