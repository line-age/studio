import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { PersonCursor } from "./person-cursor"

/**
 * An invented person's pointer on the sign-in page's picture, hovering a few
 * pixels about one spot. Hidden from assistive technology.
 */
const meta = {
  title: "Sign in/PersonCursor",
  component: PersonCursor,
  args: { x: 120, y: 60 },
  decorators: [
    (Story) => (
      <div className="relative h-40 w-80 bg-muted">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PersonCursor>

export default meta
type Story = StoryObj<typeof meta>

/** Julia, in rose. */
export const Rose: Story = {
  args: { name: "Julia", tone: "rose" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Julia")).toBeInTheDocument()
  },
}

/** Jacob, in teal. */
export const Teal: Story = {
  args: { name: "Jacob", tone: "teal", delay: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Jacob")).toBeInTheDocument()
  },
}
