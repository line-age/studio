import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import { PickItem } from "./pick-item"

/** One choice in a pop-up with a search box. */
const meta = {
  title: "Menus and pop-ups/PickItem",
  component: PickItem,
  args: { children: "Harlow trunk", onClick: fn() },
} satisfies Meta<typeof PickItem>

export default meta
type Story = StoryObj<typeof meta>

/** A choice; a press picks it. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Harlow trunk" }))
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** The one held now, ticked. */
export const Chosen: Story = { args: { chosen: true } }

/** One that adds something new leads with a plus. */
export const Adds: Story = {
  args: {
    lead: <Icon name="plus" />,
    children: "Add “Ashby spur”",
  },
}

/** A name longer than the pop-up is cut, never wrapped. */
export const LongName: Story = {
  args: {
    children:
      "Harlow and Dunmere Valley interconnection, northern extension, second line",
    chosen: true,
  },
  decorators: [
    (Story) => (
      <div className="w-60">
        <Story />
      </div>
    ),
  ],
}
