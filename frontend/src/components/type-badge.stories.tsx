import type { Meta, StoryObj } from "@storybook/react-vite"

import { TypeBadge } from "./type-badge"

/** A fact's type in a table head (Figma TypeBadge, `3:168`). */
const meta = {
  title: "Controls/TypeBadge",
  component: TypeBadge,
  parameters: { width: "fit" },
} satisfies Meta<typeof TypeBadge>

export default meta
type Story = StoryObj<typeof meta>

/** Text: "A". */
export const Text: Story = { args: { type: "text" } }

/** A number or a year: "123". */
export const NumberOrYear: Story = {
  name: "Number or year",
  args: { type: "number" },
}
