import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen, waitFor } from "storybook/test"

import { useStudio } from "../studio-store"
import { FollowMapToggle } from "./follow-map-toggle"

/** The store as Studio opens, then what the story needs on top. */
const set =
  (state: { onlyInView?: boolean; tableOpen?: boolean } = {}) =>
  () => {
    useStudio.setState(useStudio.getInitialState(), true)
    useStudio.setState(state)
  }

/**
 * "List follows the map", on the map: on, the list holds only what is in
 * view; off, the whole network. While the list is a table, following waits.
 */
const meta = {
  title: "Studio/Map/FollowMapToggle",
  component: FollowMapToggle,
  parameters: { width: "fit" },
  beforeEach: set(),
} satisfies Meta<typeof FollowMapToggle>

export default meta
type Story = StoryObj<typeof meta>

const toggle = (canvas: {
  getByRole: (role: "button", options: { name: string }) => HTMLElement
}) => canvas.getByRole("button", { name: "List follows the map" })

/** Off, as Studio opens: the list holds the whole network. */
export const Off: Story = {
  play: async ({ canvas }) => {
    await expect(toggle(canvas)).toHaveAttribute("aria-pressed", "false")
  },
}

/** On: the list follows the view. */
export const On: Story = {
  beforeEach: set({ onlyInView: true }),
  play: async ({ canvas }) => {
    await expect(toggle(canvas)).toHaveAttribute("aria-pressed", "true")
  },
}

/** On, but the list is a table: paused, dashed, and it says why. */
export const Paused: Story = {
  beforeEach: set({ onlyInView: true, tableOpen: true }),
  play: async ({ canvas }) => {
    await expect(toggle(canvas)).toHaveAccessibleDescription(
      "Paused while the table is open"
    )
  },
}

/** Pressed: the list starts following the map. */
export const TurningOn: Story = {
  name: "Turning on",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas))
    await expect(toggle(canvas)).toHaveAttribute("aria-pressed", "true")
    await expect(useStudio.getState().onlyInView).toBe(true)
  },
}

/** Reached by keyboard: its tooltip says what a press will do. */
export const Explained: Story = {
  play: async ({ userEvent }) => {
    await userEvent.tab()
    await waitFor(() =>
      expect(
        screen.getByText(
          "The list shows the whole network. Click to list only what is in this view."
        )
      ).toBeVisible()
    )
  },
}
