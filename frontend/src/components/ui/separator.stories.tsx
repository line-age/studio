import type { Meta, StoryObj } from "@storybook/react-vite"

import { Separator } from "./separator"

/** shadcn's Separator, base-nova. A thin rule between groups. */
const meta = {
  title: "Layout/Separator",
  component: Separator,
} satisfies Meta<typeof Separator>

export default meta
type Story = StoryObj<typeof meta>

/** Across, between two blocks. */
export const Horizontal: Story = {
  render: (args) => (
    <div className="flex flex-col gap-2 type-ui-sm">
      <span>Pipelines</span>
      <Separator {...args} />
      <span>Not in a pipeline</span>
    </div>
  ),
}

/** Upright, between items in a row, as in the top bar. */
export const Vertical: Story = {
  render: (args) => (
    <div className="flex h-5 items-center gap-2 type-ui-sm">
      <span>Lineage Studio</span>
      <Separator {...args} orientation="vertical" />
      <span>Natural gas</span>
    </div>
  ),
}
