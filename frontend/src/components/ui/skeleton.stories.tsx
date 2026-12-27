import type { Meta, StoryObj } from "@storybook/react-vite"

import { Skeleton } from "./skeleton"

/**
 * shadcn's Skeleton, base-nova. Studio uses it only where a section's sources
 * are being read: the value shows, the sources pulse.
 */
const meta = {
  title: "Feedback/Skeleton",
  component: Skeleton,
  args: { className: "h-4 w-40" },
} satisfies Meta<typeof Skeleton>

export default meta
type Story = StoryObj<typeof meta>

/** One line. */
export const Line: Story = {}

/** Two sources being read under a value. */
export const Sources: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      <span className="type-ui-sm">Alder Gas Co.</span>
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-36" />
    </div>
  ),
}
