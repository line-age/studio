import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { MapKey } from "./map-key"

/** The map key at the bottom left of the map (Figma MapKey, `14:1473`). */
const meta = {
  title: "Studio/Map/MapKey",
  component: MapKey,
  // Open, as this browser would remember it; Folded starts it folded.
  beforeEach: () => {
    localStorage.setItem("studio.map-key-open", "1")
  },
  // Open, the key stands above its tile: room for it above.
  decorators: [
    (Story) => (
      <div className="flex min-h-64 items-end">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MapKey>

export default meta
type Story = StoryObj<typeof meta>

/** As Studio first opens: folded to its tile; it opens, and stays open. */
export const Folded: Story = {
  beforeEach: () => {
    localStorage.removeItem("studio.map-key-open")
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole("region", { name: "Map key" })).toBeNull()
    const tile = canvas.getByRole("button", { name: "Map key" })
    await expect(tile).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(tile)
    await expect(tile).toHaveAttribute("aria-expanded", "true")
    await expect(canvas.getByRole("region", { name: "Map key" })).toBeVisible()
    await expect(localStorage.getItem("studio.map-key-open")).toBe("1")
    await userEvent.click(
      canvas.getByRole("button", { name: "Fold the map key" })
    )
    await expect(canvas.queryByRole("region", { name: "Map key" })).toBeNull()
    await expect(canvas.getByRole("button", { name: "Map key" })).toBeVisible()
  },
}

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
