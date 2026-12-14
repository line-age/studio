import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, waitFor } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"
import { BY_EDITION } from "@/test/widget-examples"

import { AreaBlock } from "./area-block"

const block = BY_EDITION.blocks[0] as Extract<WidgetBlock, { kind: "area" }>

/** Change over time, stacked, Unknown on top. Invented data. */
const meta = {
  title: "Studio/Agent/Widgets/Blocks/Area",
  component: AreaBlock,
  parameters: { width: "chat" },
  args: { block },
} satisfies Meta<typeof AreaBlock>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Pointing near an edition shows a line there and what each series holds;
 * on the right half the tip turns to the left. Leaving hides it.
 */
export const Pointing: Story = {
  play: async ({ canvas, step }) => {
    const chart = canvas.getByRole("img", {
      name: /Owner known and Owner Unknown/,
    })
    const point = (share: number) => {
      const box = chart.getBoundingClientRect()
      chart.dispatchEvent(
        new MouseEvent("mousemove", {
          bubbles: true,
          clientX: box.left + box.width * share,
          clientY: box.top + 10,
        })
      )
    }
    await step("Point at 1937", async () => {
      point(0.26)
      await waitFor(() =>
        expect(canvas.getByText("1937 edition, km")).toBeVisible()
      )
      await expect(canvas.getByText("3,900")).toBeVisible()
    })
    await step("Point at 1963, the last", async () => {
      point(0.99)
      await waitFor(() =>
        expect(canvas.getByText("1963 edition, km")).toBeVisible()
      )
    })
    await step("Leave", async () => {
      chart.dispatchEvent(
        new MouseEvent("mouseout", {
          bubbles: true,
          relatedTarget: document.body,
        })
      )
      await waitFor(() => expect(canvas.queryByText(/edition, km/)).toBeNull())
    })
  },
}

/** One edition only: its one point sits in the middle. */
export const OnePoint: Story = {
  name: "One edition",
  args: { block: { ...block, points: block.points.slice(0, 1) } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1929")).toBeVisible()
  },
}

/** A series with no value at an edition counts as nothing there. */
export const MissingValue: Story = {
  name: "A value missing",
  args: {
    block: {
      ...block,
      points: [
        { at: "1929", values: { known: 2100 } },
        { at: "1937", values: { known: 3900, unknown: 1200 } },
      ],
    },
  },
}
