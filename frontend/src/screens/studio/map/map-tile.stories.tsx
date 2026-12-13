import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { MapTile } from "./map-tile"

/** A single floating tool on the map (Figma MapTile, `14:1505`). */
const meta = {
  title: "Studio/Map/MapTile",
  component: MapTile,
  args: { tool: "reopen the card", onClick: fn() },
} satisfies Meta<typeof MapTile>

export default meta
type Story = StoryObj<typeof meta>

/** Brings the section card back once it was closed. */
export const ReopenTheCard: Story = {
  name: "Reopen the card",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Show the section's card" })
    )
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** Drawn, not built yet: it says so and does nothing. */
export const SearchAPlace: Story = {
  name: "Search a place",
  args: { tool: "search a place", onClick: undefined },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Search a place: not built yet" })
    ).toHaveAttribute("aria-disabled", "true")
  },
}

/** Measure, off: a press starts measuring. */
export const Measure: Story = {
  args: { tool: "measure", on: false },
  play: async ({ canvas, userEvent, args }) => {
    const tile = canvas.getByRole("button", { name: "Measure" })
    await expect(tile).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(tile)
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** Measure, on: a line is being measured; a press drops it. */
export const Measuring: Story = {
  args: { tool: "measure", on: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Measure" })
    ).toHaveAttribute("aria-pressed", "true")
  },
}
