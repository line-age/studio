import type { Meta, StoryObj } from "@storybook/react-vite"

import { Button } from "./ui/button"
import { ProposalCard } from "./proposal-card"

/** A proposal waiting for a person (Figma `ProposalCard`, `81:621`; inbox `216:9658`). */
const meta = {
  title: "Parts/ProposalCard",
  component: ProposalCard,
  args: {
    now: "10 in",
    proposed: "12 in",
    evidence: '"12 IN." lettered along the line, 1937 edition, grid ref. F-7',
  },
  parameters: { width: "panel-right" },
} satisfies Meta<typeof ProposalCard>

export default meta
type Story = StoryObj<typeof meta>

/** On a claim: the value now, the value proposed, the evidence; no buttons. */
export const OnAClaim: Story = { name: "On a claim" }

/** Unknown today: the orange word, never a blank. */
export const UnknownNow: Story = { name: "Unknown now", args: { now: null } }

/** In the Agent's inbox: who proposed it and the decision. */
export const InTheInbox: Story = {
  name: "In the inbox",
  args: {
    by: "cite",
    children: (
      <>
        <Button size="sm">Accept</Button>
        <Button size="sm" variant="outline">
          Reject
        </Button>
      </>
    ),
  },
}

/** Long evidence wraps, a long value breaks. */
export const LongEvidence: Story = {
  name: "Long evidence",
  args: {
    now: null,
    proposed: "Alder Gas Company of Harlow and Brecken",
    evidence:
      "The trade journal of March 1932 reports that the company completed the line from Harlow to Brecken in the autumn of the year before, and names it as owner and operator of the whole stretch.",
    by: "cite",
  },
}
