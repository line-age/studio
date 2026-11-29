import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { SectionLinkRow } from "./section-link-row"

/** A section's link to another section (Figma section 30, board D, `563:25450`). */
const meta = {
  title: "Parts/SectionLinkRow",
  component: SectionLinkRow,
  decorators: [
    (Story) => (
      <div className="w-90 bg-background" role="tree" aria-label="Links">
        <Story />
      </div>
    ),
  ],
  args: {
    role: "treeitem",
    relation: "overlaps",
    name: "Marsh Fork to Harlow",
    code: "S-0145",
    onClick: fn(),
  },
} satisfies Meta<typeof SectionLinkRow>

export default meta
type Story = StoryObj<typeof meta>

/** Confirmed by a person: the word after the code. A click opens the other one. */
export const Confirmed: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const row = canvas.getByRole("treeitem")
    await expect(row).toHaveTextContent(
      "OverlapsMarsh Fork to HarlowS-0145· Confirmed"
    )
    await userEvent.click(row)
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** Only proposed by a tool: the purple word, nothing decided here. */
export const Proposed: Story = {
  args: { relation: "same_as", proposed: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}

/** The piece a section was cut into. */
export const CutInto: Story = {
  name: "Cut into",
  args: { relation: "cut_into", name: "S-0143", code: "S-0143" },
}

/** A name too long for the row is cut. */
export const LongName: Story = {
  name: "Long name",
  args: {
    relation: "cut_from",
    name: "Example Junction to Sample City by way of the northern valley",
  },
}
