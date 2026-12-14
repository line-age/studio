import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { SkeletonList } from "./skeleton-list"

/**
 * The left list while the network is read: rows the height of the real
 * ones, a name and a count each. The pulse stops under reduced motion.
 */
const meta = {
  title: "Studio/List/SkeletonList",
  component: SkeletonList,
  decorators: [
    (Story) => (
      <div className="w-66 bg-sidebar p-1.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SkeletonList>

export default meta
type Story = StoryObj<typeof meta>

/** As the list opens: eight rows, each 28 high like a SetRow. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll("[data-slot=skeleton-row]")
    await expect(rows).toHaveLength(8)
    // The design's 28 px; on screen it is larger by the interface's zoom.
    await expect((rows[0] as HTMLElement).offsetHeight).toBe(28)
  },
}

/** Fewer rows, where a shorter list is expected. */
export const Few: Story = {
  args: { rows: 3 },
  play: async ({ canvasElement }) => {
    await expect(
      canvasElement.querySelectorAll("[data-slot=skeleton-row]")
    ).toHaveLength(3)
  },
}
