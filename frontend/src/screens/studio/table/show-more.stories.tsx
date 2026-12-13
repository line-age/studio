import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { ShowMore } from "./show-more"

/** The last row of a long group (Figma ShowMore, `13:1449`). */
const meta = {
  title: "Studio/Table/ShowMore",
  component: ShowMore,
  parameters: { width: "map" },
  decorators: [
    (Story) => (
      <table className="w-full">
        <tbody>
          <Story />
        </tbody>
      </table>
    ),
  ],
  args: { columns: 4, more: 11, onShow: fn() },
} satisfies Meta<typeof ShowMore>

export default meta
type Story = StoryObj<typeof meta>

/** Eleven more in the group: pressing shows them. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Show 11 more" }))
    await expect(args.onShow).toHaveBeenCalled()
  },
}
