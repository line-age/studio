import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"
import { settled } from "@/test/settled"

import { ColourByWidget } from "./colour-by-widget"

/**
 * The map coloured by a fact, as a live control in the chat (Figma
 * `121:116`). Invented owners and counts.
 */
const meta = {
  title: "Studio/Agent/Widgets/ColourBy",
  component: ColourByWidget,
  parameters: { width: "chat" },
  args: {
    facts: [
      { key: "owner", label: "Owner" },
      { key: "size", label: "Diameter" },
      { key: "first_seen", label: "First seen" },
    ],
    chosen: "owner",
    rows: [
      { label: "Alder Gas Co.", count: 612, colour: "pine" },
      { label: "Birch Fuel Co.", count: 388, colour: "slate" },
      { label: "Cedar Transit", count: 301, colour: "brown" },
      { label: "Dale Gas", count: 274, colour: "rose" },
      { label: "Elm Lines", count: 197, colour: "moss" },
      { label: "11 more owners", count: 140, colour: "navy" },
      { label: "Unknown", count: 412, colour: "unknown" },
    ],
    labels: { words: "Label each line with its diameter", on: false },
    onFact: fn(),
    onLabels: fn(),
    onUndo: fn(),
    onReset: fn(),
  },
  decorators: [controlled("onFact", (_, chosen: string) => ({ chosen }))],
} satisfies Meta<typeof ColourByWidget>

export default meta
type Story = StoryObj<typeof meta>

/** As the redesign file draws it: by owner, the legend block in the shell. */
export const ByOwner: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radio", { name: "Owner" })).toBeChecked()
  },
}

/** A tab pressed: the map is coloured by that fact at once. */
export const SwitchTab: Story = {
  name: "Switch tab",
  play: async ({ canvas, canvasElement, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("radio", { name: "First seen" }))
    await expect(args.onFact).toHaveBeenCalledWith("first_seen")
    await expect(
      canvas.getByRole("radio", { name: "First seen" })
    ).toBeChecked()
    // The new legend fades in: checked at rest, not halfway.
    await settled(canvasElement)
  },
}

/** The size labels turned on. */
export const LabelsOn: Story = {
  name: "Labels on",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("switch", { name: "Label each line with its diameter" })
    )
    await expect(args.onLabels).toHaveBeenCalledWith(true)
  },
}

/** Undo and Reset in the foot. */
export const UndoAndReset: Story = {
  name: "Undo and Reset",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
    await expect(args.onUndo).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole("button", { name: "Reset" }))
    await expect(args.onReset).toHaveBeenCalled()
  },
}

/** A network with no size fact: no labels switch. */
export const NoSize: Story = {
  name: "No size fact",
  args: { labels: null },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("switch")).toBeNull()
  },
}

/** Undone: folded to one line. */
export const Undone: Story = {
  args: { state: "folded" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Colour by · undone")).toBeInTheDocument()
  },
}
