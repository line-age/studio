import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { ClaimCard } from "./claim-card"
import { SourceCard } from "./source-card"

/** One claim in the fact window (Figma section 30, `573:25020`). */
const meta = {
  title: "Parts/ClaimCard",
  component: ClaimCard,
  decorators: [
    (Story) => (
      <ul className="w-112" aria-label="Accepted">
        <Story />
      </ul>
    ),
  ],
  args: {
    value: "12 in",
    details: [
      { label: "Period", value: "1931 to 1940" },
      { label: "Found by", value: "cite · 24 Nov 2026" },
      { label: "Accepted by", value: "Sample Person · 25 Nov 2026" },
    ],
    sourcesLabel: "1 source",
    children: (
      <SourceCard
        kind="Journal"
        title="Example Gazette, vol. 32 no. 3"
        where="States · p. 41"
        quote="“The company's 12-inch line from Sample City.”"
        href="https://example.org/gazette/32/3/41"
      />
    ),
  },
} satisfies Meta<typeof ClaimCard>

export default meta
type Story = StoryObj<typeof meta>

/** Accepted: found by a tool, accepted by a person. No badge. */
export const Accepted: Story = {
  play: async ({ canvas }) => {
    const card = canvas.getByRole("listitem", { name: "12 in" })
    await expect(card).toHaveTextContent("Accepted bySample Person")
    await expect(canvas.queryByText("Proposed")).toBeNull()
  },
}

/** Proposed: the purple word, nobody has accepted it yet. */
export const Proposed: Story = {
  args: {
    value: "16 in",
    proposed: true,
    details: [
      { label: "Period", value: "Not stated" },
      { label: "Found by", value: "cite · 24 Nov 2026" },
      { label: "Accepted by", value: "Nobody yet" },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Proposed")).toBeVisible()
  },
}

/** A claim the section has through its history says where it comes from. */
export const Inherited: Story = {
  args: {
    details: [
      { label: "Period", value: "1929 to 1931" },
      { label: "From", value: "S-0100, a line linked to this section" },
    ],
  },
}

/** Set by hand: a person wrote it directly, no tool found it. */
export const SetByHand: Story = {
  name: "Set by hand",
  args: {
    value: "16 in",
    details: [
      { label: "Period", value: "Not stated" },
      { label: "Set by", value: "Sample Person · 26 Nov 2026" },
      { label: "Replaced", value: "12 in" },
    ],
    sourcesLabel: "Entered by hand, no source",
    children: undefined,
  },
}

/** No period stated, and nothing else known about who made it. */
export const NoPeriod: Story = {
  name: "No period",
  args: { details: [{ label: "Period", value: "Not stated" }] },
}

/** Two sources, one under the other with a line between. */
export const TwoSources: Story = {
  name: "Two sources",
  args: {
    sourcesLabel: "2 sources",
    children: (
      <>
        <SourceCard
          kind="Journal"
          title="Example Gazette, vol. 32 no. 3"
          where="States · p. 41"
        />
        <SourceCard
          kind="Map"
          title="Example Trunk Lines map, 1937 edition"
          where="Shown on · 1937 edition"
          note="No quote, scanned map"
        />
      </>
    ),
  },
  play: async ({ canvas }) => {
    const sources = canvas.getByRole("list", { name: "Sources" })
    await expect(sources.children).toHaveLength(2)
  },
}

/** A value long enough to wrap. */
export const LongValue: Story = {
  name: "Long value",
  args: {
    value:
      "Example Natural Gas Transmission Company of the Northern Plains and Sample Fuel Co.",
  },
}
