import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { ZoomControl } from "./zoom-control"

/** In, the level, out (Figma ZoomControl, `6:214`). */
const meta = {
  title: "Studio/Map/ZoomControl",
  component: ZoomControl,
  args: { level: 8.4, onZoomIn: fn(), onZoomOut: fn() },
  // On the map it is as wide as its buttons.
  decorators: [
    (Story) => (
      <div className="flex">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ZoomControl>

export default meta
type Story = StoryObj<typeof meta>

/** The level is shown whole. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByRole("group", { name: "Zoom" })).toHaveTextContent(
      "8"
    )
    await userEvent.click(canvas.getByRole("button", { name: "Zoom in" }))
    await expect(args.onZoomIn).toHaveBeenCalled()
    await userEvent.click(canvas.getByRole("button", { name: "Zoom out" }))
    await expect(args.onZoomOut).toHaveBeenCalled()
  },
}

/** Before the map has said where it is: no level. */
export const NoLevel: Story = {
  name: "No level yet",
  args: { level: null },
}
