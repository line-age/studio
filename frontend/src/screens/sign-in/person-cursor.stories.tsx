import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { PersonCursor } from "./person-cursor"

/**
 * An invented person's pointer on the sign-in page's picture, drifting slowly
 * along its path. Hidden from assistive technology.
 */
const meta = {
  title: "Sign in/PersonCursor",
  component: PersonCursor,
  args: { path: "M40 40 C120 20 200 80 240 60", seconds: 6 },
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

/** Julia, in the soft blue. */
export const Blue: Story = {
  args: { name: "Julia", tone: "blue" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Julia")).toBeInTheDocument()
  },
}

/** Jacob, in the dark slate. */
export const Slate: Story = {
  args: { name: "Jacob", tone: "slate", delay: 3 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Jacob")).toBeInTheDocument()
  },
}
