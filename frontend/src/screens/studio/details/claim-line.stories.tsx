import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ClaimLine } from "./claim-line"

/** What heads a claim's sources, in a fact opened in Details (Figma `387:3378`). */
const meta = {
  title: "Studio/Details/ClaimLine",
  component: ClaimLine,
  decorators: [
    (Story) => (
      <div className="w-70 rounded-lg bg-band p-2.5">
        <Story />
      </div>
    ),
  ],
  args: { value: "16 in", state: "cited", period: "by 1947" },
} satisfies Meta<typeof ClaimLine>

export default meta
type Story = StoryObj<typeof meta>

/** One of several claims: its value, its state, its period. */
export const Cited: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("16 in")).toBeVisible()
    await expect(canvas.getByText("Cited")).toBeVisible()
  },
}

/** The only claim: the row above says its value. */
export const ValueAbove: Story = {
  name: "Value said above",
  args: { value: undefined },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("16 in")).toBeNull()
  },
}

/** A proposal waiting: its purple word. */
export const Proposed: Story = {
  args: { value: "18 in", state: "proposed", period: "from 1953" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}

/** A value a person typed: no source, said so. */
export const ByHand: Story = {
  name: "By hand",
  args: {
    value: "Calder Valley Gas Co.",
    state: "by hand",
    period: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Entered by hand")).toBeVisible()
  },
}
