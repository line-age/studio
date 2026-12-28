import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { MapKey } from "./map-key"

/** The map key at the bottom left of the map. */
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
      <div className="flex min-h-64 items-end justify-end">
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
    await waitFor(() =>
      expect(canvas.getByRole("region", { name: "Map key" })).toBeVisible()
    )
    await expect(localStorage.getItem("studio.map-key-open")).toBe("1")
    await userEvent.click(
      canvas.getByRole("button", { name: "Fold the map key" })
    )
    await expect(canvas.queryByRole("region", { name: "Map key" })).toBeNull()
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Map key" })).toBeVisible()
    )
  },
}

/** How lines are drawn, and no pipeline colours (the left list says them). */
export const LinesOnly: Story = {
  name: "Lines only",
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByText("Unplaced")).toBeVisible())
    await expect(
      canvas.getAllByRole("listitem").map((row) => row.textContent)
    ).toEqual(["In a pipeline", "Unplaced", "Proposed"])
    await expect(canvas.queryByText(/^Colour:/)).toBeNull()
  },
}

/**
 * The chat coloured the map by a fact: its colours follow the key, each a
 * filled circle, Unknown last in its own orange. The × takes them off the map.
 */
export const WithChatColours: Story = {
  args: {
    colours: [
      { label: "Alder Gas Co.", count: 12, colour: "chart-1" },
      { label: "Birch Fuel Co.", count: 5, colour: "chart-2" },
      { label: "2 others", count: 3, colour: "muted" },
      { label: "Unknown", count: 7, colour: "unknown" },
    ],
    onRemoveColours: fn(),
  },
  play: async ({ args, canvas, userEvent }) => {
    const colours = canvas.getByRole("region", {
      name: "Colours from the chat",
    })
    await expect(colours).toHaveTextContent("Alder Gas Co.12")
    await expect(colours).toHaveTextContent("Unknown7")
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove the colours from the chat" })
    )
    await expect(args.onRemoveColours).toHaveBeenCalled()
  },
}
