import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { PersonCursor } from "./person-cursor"

/**
 * An invented person's pointer on the sign-in page's picture, resting and now
 * and then drifting a little way along its path. Hidden from assistive technology.
 */
const meta = {
  title: "Sign in/PersonCursor",
  component: PersonCursor,
  args: { path: "M80 50 C110 40 150 60 170 80", seconds: 20 },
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
