import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { PointHandle } from "./point-handle"

/** A dot on the line being edited (Figma PointHandle, `519:4179`). */
const meta = {
  title: "Studio/Map/PointHandle",
  component: PointHandle,
  args: { kind: "point", label: "Point 2 of 4" },
  decorators: [
    (Story) => (
      <div className="flex size-24 items-center justify-center">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PointHandle>

export default meta
type Story = StoryObj<typeof meta>

/** A point of the line. */
export const Point: Story = {}

/** Between two points: dragged, or pressed with Enter, it becomes one. */
export const Midpoint: Story = {
  args: {
    kind: "midpoint",
    label: "Add a point between 2 and 3",
    onEnter: fn(),
  },
  play: async ({ canvas, userEvent, args }) => {
    canvas.getByRole("button").focus()
    await userEvent.keyboard("{Enter}")
    await expect(args.onEnter).toHaveBeenCalledOnce()
  },
}

/** Under the pointer while it is dragged. */
export const Held: Story = { args: { held: true } }

/** With the focus: the arrows move it, Shift further, and Delete removes it. */
export const Chosen: Story = {
  args: { onArrow: fn(), onDelete: fn() },
  play: async ({ canvas, userEvent, args }) => {
    canvas.getByRole("button").focus()
    await userEvent.keyboard("{ArrowUp}{Shift>}{ArrowLeft}{/Shift}{Delete}")
    await expect(args.onArrow).toHaveBeenNthCalledWith(1, "ArrowUp", false)
    await expect(args.onArrow).toHaveBeenNthCalledWith(2, "ArrowLeft", true)
    await expect(args.onDelete).toHaveBeenCalledOnce()
  },
}
