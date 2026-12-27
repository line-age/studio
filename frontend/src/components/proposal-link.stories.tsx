import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { ProposalLink } from "./proposal-link"

/** A link between a proposal and the Agent (Figma `ProposalLink`, `81:408`). */
const meta = {
  title: "Studio/Agent/Cards/ProposalLink",
  component: ProposalLink,
  args: { children: "Diameter 12 in, from the 1937 edition", onClick: fn() },
  parameters: { width: "panel-right" },
} satisfies Meta<typeof ProposalLink>

export default meta
type Story = StoryObj<typeof meta>

/** From an answer to the proposal it made; a press follows it. */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button"))
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** The badge reads "Proposed" where that says more than "AI". */
export const Proposed: Story = { args: { badge: "Proposed" } }

/** A long line is cut with an ellipsis. */
export const LongText: Story = {
  name: "Long text",
  args: {
    children:
      "Owner Alder Gas Co., from Invented Gas Review 1932-03-01, Vol 32 Iss 3, page 41",
  },
}
