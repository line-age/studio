import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen, waitFor } from "storybook/test"

import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card"

/**
 * shadcn's Hover Card, base-nova (Base UI Preview Card). Studio uses it for
 * what a word means on pointing ("Inferred"). Pointing is flaky in a story
 * under coverage (plan 2026-12-06-001), so the open state is shown with
 * `defaultOpen` and focus is what opens it in play.
 */
const meta = {
  title: "Menus and pop-ups/HoverCard",
  component: HoverCard,
  parameters: { width: "fit" },
} satisfies Meta<typeof HoverCard>

export default meta
type Story = StoryObj<typeof meta>

function Card({ open }: { open?: boolean }) {
  return (
    <div className="pb-28">
      <HoverCard defaultOpen={open}>
        <HoverCardTrigger
          href="#inferred"
          className="type-ui-sm text-muted-foreground underline decoration-dotted"
        >
          Inferred
        </HoverCardTrigger>
        <HoverCardContent>
          Worked out from what store holds, not said by any source. Check it
          before you rely on it.
        </HoverCardContent>
      </HoverCard>
    </div>
  )
}

/** Closed: the word with its dotted underline. */
export const Closed: Story = { render: () => <Card /> }

/** Open: the card under the word. */
export const Open: Story = {
  render: () => <Card open />,
  play: async () => {
    await waitFor(async () =>
      expect(
        await screen.findByText(/Worked out from what store holds/)
      ).toBeVisible()
    )
  },
}
