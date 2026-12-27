import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { GeometryEditBar } from "./geometry-edit-bar"

/** The bar while a section's geometry is edited (Figma, `519:4179`). */
const meta = {
  title: "Studio/Map/GeometryEditBar",
  component: GeometryEditBar,
  args: { onCancel: fn() },
  decorators: [
    (Story) => (
      <div className="flex min-h-48 items-end justify-center">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof GeometryEditBar>

export default meta
type Story = StoryObj<typeof meta>

/** Just opened: there is nothing to take back or save, only a way out. */
export const Unchanged: Story = {
  play: async ({ canvas, userEvent, args }) => {
    for (const name of ["Undo", "Redo", "Save"])
      await expect(canvas.getByRole("button", { name })).toBeDisabled()
    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }))
    await expect(args.onCancel).toHaveBeenCalledOnce()
  },
}

/** A point has moved and another was taken back: all four work. */
export const Changed: Story = {
  args: { onUndo: fn(), onRedo: fn(), onSave: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
    await userEvent.click(canvas.getByRole("button", { name: "Redo" }))
    await userEvent.click(canvas.getByRole("button", { name: "Save" }))
    await expect(args.onUndo).toHaveBeenCalledOnce()
    await expect(args.onRedo).toHaveBeenCalledOnce()
    await expect(args.onSave).toHaveBeenCalledOnce()
  },
}

/** Being saved: nothing on the bar does anything until there is an answer. */
export const Saving: Story = {
  args: { onUndo: fn(), onRedo: fn(), onSave: fn(), saving: true },
  play: async ({ canvas }) => {
    for (const name of ["Undo", "Redo", "Cancel", "Saving"])
      await expect(canvas.getByRole("button", { name })).toBeDisabled()
  },
}
