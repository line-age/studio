import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { MapBar } from "./map-bar"

/**
 * The bar above the map (Figma MapBar, `6:157`): the list's toggle, the
 * trail, and the toggles of the table and the right panel.
 */
const meta = {
  title: "Studio/Map/MapBar",
  component: MapBar,
  parameters: { width: "map" },
  args: {
    network: "Natural gas",
    list: { on: true, onToggle: fn() },
    table: { on: true, onToggle: fn() },
    right: { on: true, onToggle: fn() },
    onRoot: fn(),
  },
} satisfies Meta<typeof MapBar>

export default meta
type Story = StoryObj<typeof meta>

/** Nothing clicked: the trail is the network alone. */
export const Network: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Natural gas")).toHaveAttribute(
      "aria-current",
      "page"
    )
    for (const name of ["List", "Table", "Details"]) {
      await expect(canvas.getByRole("button", { name })).toHaveAttribute(
        "aria-pressed",
        "true"
      )
    }
  },
}

/** A pipeline and one of its sections: the network's name goes back to all. */
export const WithATrail: Story = {
  name: "With a trail",
  args: {
    trail: [
      { label: "Harlow to Dunmere trunk", onClick: fn() },
      { label: "S-0142" },
    ],
  },
  play: async ({ canvas, args, userEvent }) => {
    await expect(canvas.getByText("S-0142")).toHaveAttribute(
      "aria-current",
      "page"
    )
    await userEvent.click(canvas.getByRole("button", { name: "Natural gas" }))
    await expect(args.onRoot).toHaveBeenCalled()
  },
}

/**
 * The table closed: "Filter · 2", on (blue, with the filter icon), opens
 * the table with its filter open. No chip repeats the left list's choice.
 */
export const TableClosed: Story = {
  name: "Table closed",
  args: {
    table: { on: false, onToggle: fn() },
    filters: 2,
    onFilter: fn(),
  },
  play: async ({ canvas, args, userEvent }) => {
    const filter = canvas.getByRole("button", { name: "Filter · 2" })
    await expect(filter.querySelector("svg")).not.toBeNull()
    await expect(filter).toHaveClass("text-primary")
    await userEvent.click(filter)
    await expect(args.onFilter).toHaveBeenCalled()
    await expect(args.table.onToggle).not.toHaveBeenCalled()
    await expect(canvas.queryByText("Harlow to Dunmere trunk")).toBeNull()
  },
}

/** The table open: the chip and "Filter · 1" stay in the bar. */
export const TableOpen: Story = {
  name: "Table open, filters on",
  args: {
    table: { on: true, onToggle: fn() },
    filters: 1,
    onFilter: fn(),
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Filter · 1" })
    ).toBeVisible()
    await expect(
      canvas.getByRole("button", {
        name: "Show all sections, not only Harlow to Dunmere trunk",
      })
    ).toBeVisible()
  },
}

/** Everything around the map closed: the toggles stand unpressed. */
export const AllClosed: Story = {
  name: "All closed",
  args: {
    list: { on: false, onToggle: fn() },
    table: { on: false, onToggle: fn() },
    right: { on: false, onToggle: fn() },
  },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Details" }))
    await expect(args.right.onToggle).toHaveBeenCalled()
  },
}

/** Loading a link that opens on a section: its step pulses after the network. */
export const TrailLoading: Story = {
  name: "Trail loading",
  args: { trailPending: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Natural gas")).toBeVisible()
    await expect(
      canvas
        .getByRole("navigation", { name: "Trail" })
        .querySelector("[data-slot=skeleton]")
    ).not.toBeNull()
  },
}
