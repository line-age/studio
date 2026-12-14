import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import type { WidgetBlock } from "@/data/agent/widget-spec"
import { BY_EDITION } from "@/test/widget-examples"
import { atWidgetWidth, widthsIn } from "@/test/widget-width"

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

/** Each edition is a button: focus shows its tooltip, a press picks the edition. */
export const PickAnEdition: Story = {
  name: "Pick an edition",
  args: { onPick: fn(), onPoint: fn() },
  play: async ({ canvas, userEvent, args }) => {
    const edition = canvas.getByRole("button", { name: /^1950 edition/ })
    await userEvent.tab()
    while (document.activeElement !== edition) await userEvent.tab()
    await expect(await canvas.findByTestId("chart-tooltip")).toHaveTextContent(
      "1950 edition, km"
    )
    await expect(args.onPoint).toHaveBeenLastCalledWith(["1950"])
    await userEvent.click(edition)
    await expect(args.onPick).toHaveBeenCalledWith("1950")
  },
}

/**
 * The chart is drawn at the width it is given, never stretched: its drawing
 * is as wide as it shows, and it fills the widget's width less its padding.
 */
async function drawnAtItsWidth(canvasElement: HTMLElement, chart: Element) {
  await waitFor(async () => {
    const { frame, part } = widthsIn(canvasElement, chart)
    await expect(part / frame).toBeGreaterThan(0.9)
    const svg = chart as SVGSVGElement
    await expect(
      Math.abs(svg.viewBox.baseVal.width - svg.clientWidth)
    ).toBeLessThanOrEqual(1)
  })
}

/** In the chat at its narrowest the chart fits it and says fewer years. */
export const Narrow: Story = {
  decorators: [atWidgetWidth("narrow")],
  play: async ({ canvas, canvasElement }) => {
    await drawnAtItsWidth(canvasElement, canvas.getByRole("img"))
  },
}

/** In a widened chat the chart widens with it and has room for more years. */
export const Wide: Story = {
  decorators: [atWidgetWidth("wide")],
  parameters: { width: "chat-wide" },
  play: async ({ canvas, canvasElement }) => {
    await drawnAtItsWidth(canvasElement, canvas.getByRole("img"))
    await expect(
      widthsIn(canvasElement, canvas.getByRole("img")).part
    ).toBeGreaterThan(400)
  },
}
