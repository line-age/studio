import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, within } from "storybook/test"

import { parseNetwork, type Network } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { inStudio, type CardStoryArgs } from "@/test/studio-story"

import { AgentInbox } from "./agent-inbox"

/**
 * What tools proposed, above the chat (Figma section 36, board C): each
 * proposal on the chat's card, a cut as a line to look at, and a line for
 * more than twenty. On the invented test network: a proposed pipeline, a
 * proposed end and a candidate claim.
 */
const withCut = (): Network => {
  const network = evidenceNetwork()
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-6"
        ? {
            ...s,
            proposedEnds: [
              ...s.proposedEnds,
              { ...s.proposedEnds[0], id: "pe-2", kind: "cut" },
            ],
          }
        : s
    ),
  })
}

const withMany = (): Network => {
  const network = evidenceNetwork()
  return parseNetwork({
    ...network,
    sections: network.sections.map((s) =>
      s.id === "s-2"
        ? {
            ...s,
            claims: s.claims!.map((c) =>
              c.attribute === "Diameter"
                ? {
                    ...c,
                    proposals: Array.from({ length: 24 }, (_, i) => ({
                      value: `${i + 6} in`,
                      citation: { source: `Invented review ${i + 1}` },
                    })),
                  }
                : c
            ),
          }
        : s
    ),
  })
}

const spies: CardStoryArgs = {
  onReport: fn(),
  onStart: fn(),
  onStop: fn(),
  onAsk: fn(),
  onDraft: fn(),
}

const meta = {
  title: "Studio/Agent/Cards/Inbox",
  component: AgentInbox,
  decorators: [inStudio(evidenceNetwork)],
  // The grey block's colours: a token question for Figma (see DecisionCard).
  parameters: { a11y: { test: "todo" } },
  args: spies,
} satisfies Meta<CardStoryArgs>

export default meta
type Story = StoryObj<CardStoryArgs>

/** Folded: the count, until it is opened. */
export const Folded: Story = {}

/** Open: a proposed pipeline, a proposed end and a candidate claim, each a card. */
export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /3 proposals waiting/ })
    )
    const pipeline = canvas.getByRole("article", {
      name: "Make one pipeline of 1 section",
    })
    await expect(
      within(pipeline).getByRole("button", { name: "Confirm all 1" })
    ).toBeVisible()
    await expect(
      canvas.getByRole("article", { name: /^Last seen of .*: 1931$/ })
    ).toBeVisible()
    await expect(
      canvas.getByRole("article", { name: /^Diameter of .*: 8 in$/ })
    ).toBeVisible()
  },
}

/** Rejected: the card leaves the list and the count drops. */
export const Decided: Story = {
  play: async (context) => {
    await Open.play!(context)
    const { canvas, userEvent } = context
    const end = canvas.getByRole("article", { name: /^Last seen of/ })
    await userEvent.click(within(end).getByRole("button", { name: "Reject" }))
    await expect(
      await canvas.findByRole("button", { name: /2 proposals waiting/ })
    ).toBeVisible()
  },
}

/** A cut: a line to look at, decided in Same section. */
export const Cut: Story = {
  decorators: [inStudio(withCut)],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /proposals waiting/ })
    )
    await expect(
      canvas.getByRole("button", { name: "Show on map" })
    ).toBeVisible()
  },
}

/** Past twenty: a line says how many more wait. */
export const MoreThanTwenty: Story = {
  decorators: [inStudio(withMany)],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: /proposals waiting/ })
    )
    await expect(canvas.getByText("6 more proposals waiting.")).toBeVisible()
    await expect(
      canvas.getByRole("button", { name: "Show 6 more" })
    ).toBeVisible()
  },
}
