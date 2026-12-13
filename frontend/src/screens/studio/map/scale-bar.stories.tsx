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
      canvas.getByRole("img", { name: "Scale: 100 m for each step" })
    ).toBeVisible()
  },
}
