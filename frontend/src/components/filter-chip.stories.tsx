import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { FilterChip } from "./filter-chip"

/** One filter in force, with a button that takes it off. Not in Figma yet. */
const meta = {
  title: "Parts/FilterChip",
  component: FilterChip,
  args: {
    children: "State: Ohio",
    removeLabel: "Remove the filter: State: Ohio",
    onRemove: fn(),
  },
} satisfies Meta<typeof FilterChip>

export default meta
type Story = StoryObj<typeof meta>

/** A filter with no hint; the cross takes it off. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Remove the filter: State: Ohio" })
    )
    await expect(args.onRemove).toHaveBeenCalledOnce()
  },
}

/** With a hint: focusing the label says what the filter does. */
export const WithHint: Story = {
  name: "With hint",
  args: { hint: "Only sections that cross Ohio" },
  play: async ({ userEvent }) => {
    await userEvent.tab()
    const hint = await screen.findByText("Only sections that cross Ohio")
    // It fades in.
    await waitFor(() => expect(hint).toBeVisible())
  },
}

/** A long filter is cut, so the cross stays in reach. */
export const LongLabel: Story = {
  name: "Long label",
  args: {
    children:
      "First shown by: 1929 edition, 1931 edition, 1937 edition, 1947 edition",
    removeLabel: "Remove the filter: First shown by",
  },
  decorators: [
    (Story) => (
      <div className="w-48">
        <Story />
      </div>
    ),
  ],
}
