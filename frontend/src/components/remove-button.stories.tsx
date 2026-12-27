import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { RemoveButton } from "./remove-button"

/** The one × that takes a thing off. */
const meta = {
  title: "Buttons/RemoveButton",
  component: RemoveButton,
  args: { label: "Remove the Owner filter", onClick: fn() },
  decorators: [
    (Story) => (
      <div className="flex p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RemoveButton>

export default meta
type Story = StoryObj<typeof meta>

/** How wide and high the pressed area is, its overhang included. */
const target = (button: HTMLElement) => {
  const over = getComputedStyle(button, "::after")
  // Whole pixels: Storybook draws at the interface's 110%, a hair under 24.
  return [over.width, over.height].map((side) => Math.round(parseFloat(side)))
}

/** Inside a chip or a field: 16 drawn, 24 pressed. */
export const Small: Story = {
  play: async ({ canvas, args, userEvent }) => {
    const button = canvas.getByRole("button", { name: args.label })
    await expect(target(button)).toEqual([24, 24])
    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** At the end of a row: 20 drawn, 24 pressed. */
export const Medium: Story = {
  args: { size: "md" },
  play: async ({ canvas, args }) => {
    const button = canvas.getByRole("button", { name: args.label })
    await expect(target(button)).toEqual([24, 24])
  },
}
