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
