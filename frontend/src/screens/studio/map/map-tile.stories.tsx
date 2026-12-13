import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { MapTile } from "./map-tile"

/** A single floating tool on the map (Figma MapTile, `14:1505`). */
const meta = {
  title: "Studio/Map/MapTile",
  component: MapTile,
  args: { tool: "search a place", onClick: fn() },
} satisfies Meta<typeof MapTile>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Search a place, closed: a press opens the search box. Pressed with the
 * mouse it gives its focus back, so the next key draws no ring around it.
 */
export const SearchAPlace: Story = {
  name: "Search a place",
  args: { expanded: false },
  play: async ({ canvas, userEvent, args }) => {
    const tile = canvas.getByRole("button", { name: "Search a place" })
    await expect(tile).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(tile)
    await expect(args.onClick).toHaveBeenCalled()
    await expect(tile).not.toHaveFocus()
  },
}

/** Search a place, open: its box shows beside it. */
export const SearchOpen: Story = {
  name: "Search a place, open",
  args: { on: true, expanded: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Search a place" })
    ).toHaveAttribute("aria-expanded", "true")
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

/** The map key, folded to its tile: an icon like the other tiles. */
export const MapKey: Story = {
  name: "Map key",
  args: { tool: "map key", expanded: false },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Map key" })
    ).toHaveAttribute("aria-expanded", "false")
  },
}

/** Tabbed to: the thin keyboard ring, 2 px. */
export const KeyboardFocus: Story = {
  name: "Keyboard focus",
  args: { tool: "measure" },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    const tile = canvas.getByRole("button", { name: "Measure" })
    await expect(tile).toHaveFocus()
    // The ring fades in with the button's transition: wait for its end.
    await waitFor(() =>
      expect(getComputedStyle(tile).boxShadow).toMatch(/ 0px 0px 0px 2px,/)
    )
  },
}
