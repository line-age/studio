import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ScaleBar } from "./scale-bar"

/** The scale bar at the bottom left of the map (Figma ScaleBar, `14:1488`). */
const meta = {
  title: "Studio/Map/ScaleBar",
  component: ScaleBar,
  args: { metresPerPixel: 250 },
} satisfies Meta<typeof ScaleBar>

export default meta
type Story = StoryObj<typeof meta>

/** Zoomed to a few counties: steps of 10 km. */
export const Counties: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: "Scale: 10 km for each step" })
    ).toBeVisible()
  },
}

/** Zoomed close: steps in metres. */
export const Close: Story = {
  args: { metresPerPixel: 4 },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: "Scale: 200 m for each step" })
    ).toBeVisible()
  },
}

/**
 * Zoomed out to the whole country, where the labels are longest: 0 and the
 * whole distance only, standing apart.
 */
export const LabelsApart: Story = {
  name: "Labels apart",
  args: { metresPerPixel: 9000 },
  play: async ({ canvasElement }) => {
    const labels = [...canvasElement.querySelectorAll("[aria-hidden] span")]
    await expect(labels.map((l) => l.textContent)).toEqual(["0", "1000 km"])
    const boxes = labels.map((l) => l.getBoundingClientRect())
    for (let i = 1; i < boxes.length; i += 1) {
      await expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right)
    }
  },
}

/** In miles, zoomed to a few counties: steps of 10 mi. */
export const Miles: Story = {
  args: { unit: "mi" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: "Scale: 10 mi for each step" })
    ).toBeVisible()
  },
}

/** In miles, zoomed close: steps in feet. */
export const Feet: Story = {
  args: { metresPerPixel: 4, unit: "mi" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: "Scale: 1000 ft for each step" })
    ).toBeVisible()
  },
}
