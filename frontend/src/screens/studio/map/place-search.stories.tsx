import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { PlaceSearch } from "./place-search"

/** Answers Mapbox's place search with invented places, or a failure. */
function answerPlaces(names: string[] | "fails") {
  return () => {
    const real = window.fetch
    window.fetch = () =>
      Promise.resolve(
        names === "fails"
          ? new Response("{}", { status: 500 })
          : Response.json({
              features: names.map((name, i) => ({
                properties: {
                  mapbox_id: `place-${i}`,
                  name,
                  place_formatted: "Invented County, Nowhere",
                  coordinates: { longitude: -97 + i, latitude: 36 },
                },
              })),
            })
      )
    return () => {
      window.fetch = real
    }
  }
}

/** The search box beside the map's Search a place tile. */
const meta = {
  title: "Studio/Map/PlaceSearch",
  component: PlaceSearch,
  args: {
    token: "pk.story",
    near: () => ({ center: [-97.5, 35.25] }),
    onPick: fn(),
    onClose: fn(),
  },
  decorators: [
    (Story) => (
      <div className="min-h-72">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlaceSearch>

export default meta
type Story = StoryObj<typeof meta>

/** Just opened: the box takes the cursor. */
export const Empty: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("combobox", { name: "Place" })).toHaveFocus()
  },
}

/** Places found: name and region; the keys move through them, Enter picks. */
export const Found: Story = {
  beforeEach: answerPlaces(["Alder Springs", "Birch Hollow", "Cedar Ford"]),
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.type(canvas.getByRole("combobox"), "town")
    await expect(
      await canvas.findByRole("option", { name: /Alder Springs/ })
    ).toHaveAttribute("aria-selected", "true")
    await userEvent.keyboard("{ArrowDown}{Enter}")
    await expect(args.onPick).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Birch Hollow" })
    )
  },
}

/** Nothing matches. */
export const NothingFound: Story = {
  name: "No places found",
  beforeEach: answerPlaces([]),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("combobox"), "zzz")
    await expect(await canvas.findByText("No places found")).toBeVisible()
  },
}

/** Mapbox did not answer. */
export const Failed: Story = {
  beforeEach: answerPlaces("fails"),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("combobox"), "town")
    await expect(
      await canvas.findByText("Couldn't search places. Try again in a moment.")
    ).toBeVisible()
  },
}

/** No map token: it says so and cannot be typed in. */
export const NoToken: Story = {
  name: "No map token",
  args: { token: "" },
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByText("Place search needs a map token")).toBeVisible()
    )
    await expect(canvas.getByRole("combobox")).toBeDisabled()
  },
}
