import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { AttributeRow } from "./attribute-row"

/** One claim row of a section in the right panel (Figma `AttributeRow`). */
const meta = {
  title: "Parts/AttributeRow",
  component: AttributeRow,
  decorators: [
    (Story) => (
      <div className="w-90 bg-background" role="tree" aria-label="Claims">
        <Story />
      </div>
    ),
  ],
  args: {
    role: "treeitem",
    label: "Diameter",
    value: "12 in",
    sources: 2,
  },
} satisfies Meta<typeof AttributeRow>

export default meta
type Story = StoryObj<typeof meta>

/** A cited value with how many sources cite it. */
export const Known: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("treeitem")).toHaveTextContent(
      "Diameter12 inCited by2sources"
    )
  },
}

/** No accepted, cited claim: the orange word, never a blank. */
export const Unknown: Story = {
  args: { value: null, sources: 0 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
  },
}

/** A proposal waits on the claim: the purple badge before the source count. */
export const Proposal: Story = {
  args: { proposals: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("1 proposal")).toBeVisible()
  },
}

/** The sources are still being read: their place pulses, the value shows. */
export const Loading: Story = {
  args: { sourcesLoading: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Reading sources")).toBeVisible()
    await expect(canvas.getByText("12 in")).toBeVisible()
  },
}

/** The row chosen in the panel: the blue edge and tint. */
export const Selected: Story = {
  args: { selected: true, "aria-selected": true },
}

/** A value too long for the row is cut; the count stays. */
export const LongValue: Story = {
  name: "Long value",
  args: {
    label: "Owner",
    value:
      "Example Natural Gas Transmission Company of the Northern Plains; Sample Fuel Co.",
  },
}
