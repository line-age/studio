import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { MapKey } from "./map-key"

/** The map key at the bottom left of the map (Figma MapKey, `14:1473`). */
const meta = {
  title: "Studio/Map/MapKey",
  component: MapKey,
} satisfies Meta<typeof MapKey>

export default meta
type Story = StoryObj<typeof meta>

/** No colours given: how lines are drawn. */
export const ColourNone: Story = {
  name: "Colour none",
  play: async ({ canvas }) => {
    await expect(canvas.getByText("A fact is Unknown")).toBeVisible()
    await expect(canvas.queryByText(/^Colour:/)).toBeNull()
  },
}

/** Pipelines coloured from Details: two swatches, then how many more. */
export const ByPipeline: Story = {
  name: "Colour by pipeline",
  args: {
    colours: [
      { label: "North line", color: "#0d9488" },
      { label: "South line", color: "#92400e" },
      { label: "East spur", color: "#be185d" },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("North line")).toBeVisible()
    await expect(canvas.getByText("1 more")).toBeVisible()
  },
}
