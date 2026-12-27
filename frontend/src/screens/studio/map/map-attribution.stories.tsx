import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { MapAttribution } from "./map-attribution"

/** The bottom right of the map (Figma Attribution, `14:1550`). */
const meta = {
  title: "Studio/Map/Attribution",
  component: MapAttribution,
} satisfies Meta<typeof MapAttribution>

export default meta
type Story = StoryObj<typeof meta>

/** Each credit as a link to its terms, and no wordmark. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "© Mapbox" })).toBeVisible()
    await expect(
      canvas.getByRole("link", { name: "© OpenStreetMap" })
    ).toBeVisible()
    await expect(canvas.queryByText("Lineage")).toBeNull()
  },
}

/** While a section's geometry is edited, the map laid under it is named. */
export const OverAMap: Story = {
  name: "Over a map",
  args: { edition: "1937 edition" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1937 edition")).toBeVisible()
  },
}
