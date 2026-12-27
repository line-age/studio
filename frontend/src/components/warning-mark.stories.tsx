import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { WarningMark } from "./warning-mark"

/**
 * The warning icon after a value (Figma section 30, `563:24267`): two claims
 * disagree, or a section's own value is not its pipeline's. The sentence is
 * its spoken label and its tooltip. No story points at it: hover in a story
 * was flaky (plan 2026-12-06-001); the tooltip wants an RTL test.
 */
const meta = {
  title: "Labels/WarningMark",
  component: WarningMark,
  args: {
    why: "Sources disagree: 12 in from 1931, 16 in from 1931.",
  },
} satisfies Meta<typeof WarningMark>

export default meta
type Story = StoryObj<typeof meta>

/** Beside a value, in the text colour. */
export const BesideAValue: Story = {
  name: "Beside a value",
  render: (args) => (
    <span className="flex items-center gap-1 type-ui-sm">
      12 in <WarningMark {...args} />
    </span>
  ),
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("img", { name: /Sources disagree/ })
    ).toBeVisible()
  },
}
