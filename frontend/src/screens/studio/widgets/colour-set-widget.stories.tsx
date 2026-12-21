import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { ColourSetWidget } from "./colour-set-widget"

/**
 * One set in a colour of its own, as a live control in the chat (Figma
 * `121:185`). Invented set.
 */
const meta = {
  title: "Studio/Agent/Widgets/ColourASet",
  component: ColourSetWidget,
  parameters: { width: "chat" },
  args: {
    count: 23,
    set: "North line",
    colour: "rose",
    fade: false,
    onColour: fn(),
    onFade: fn(),
    onUndo: fn(),
    onSelect: fn(),
  },
} satisfies Meta<typeof ColourSetWidget>

export default meta
type Story = StoryObj<typeof meta>

/** The shell round the set's block: its count and Select 23. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("23 sections")).toBeVisible()
    await expect(
      canvas.getByRole("button", { name: "Select 23" })
    ).toBeVisible()
  },
}

/** Undo and Select in the foot. */
export const UndoAndSelect: Story = {
  name: "Undo and Select",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
    await expect(args.onUndo).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole("button", { name: "Select 23" }))
    await expect(args.onSelect).toHaveBeenCalled()
  },
}

/** A colour asked for that the map has not: why, before what fading does. */
export const AskedNote: Story = {
  name: "Colour not on the map",
  args: {
    note: "Teal is not one of the map's colours, so it is drawn in purple.",
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(
        "Teal is not one of the map's colours, so it is drawn in purple. The rest of the network is drawn faint, in grey."
      )
    ).toBeVisible()
  },
}
