import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Button } from "@/components/ui/button"
import type { ClaimEntry } from "@/data/schema"

import { ClaimsBlock } from "./claims-block"

const citation = (n: number) => ({
  source: `Plains Gas Review, ${1930 + n}`,
  role: "states" as const,
  locator: `p. ${200 + n}`,
  quote: `the ${n}th notice of the Calder line`,
})

const cited: ClaimEntry = {
  value: "16 in",
  state: "accepted",
  valid: "../1947",
  replaced: [],
  citations: [1, 2, 3, 4, 5].map(citation),
}

const proposed: ClaimEntry = {
  value: "18 in",
  state: "proposed",
  valid: "1953/..",
  replaced: [],
  citations: [citation(9)],
}

/** A fact opened in place under its row (Figma `8:549`). */
const meta = {
  title: "Studio/Details/ClaimsBlock",
  component: ClaimsBlock,
  decorators: [
    (Story) => (
      <div className="w-74">
        <Story />
      </div>
    ),
  ],
  args: { label: "Diameter", entries: [cited, proposed] },
} satisfies Meta<typeof ClaimsBlock>

export default meta
type Story = StoryObj<typeof meta>

/** Accepted first and open; three citations, then "Show 2 more". */
export const TwoClaims: Story = {
  name: "Two claims",
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4)
    await userEvent.click(canvas.getByRole("button", { name: "Show 2 more" }))
    await expect(canvas.getAllByRole("listitem")).toHaveLength(5)
  },
}

/** A citation clicked shows its words; another clicked takes their place. */
export const QuoteOpen: Story = {
  name: "Quote open",
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /1931/ }))
    await expect(canvas.getByText(/1th notice/)).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: /1932/ }))
    await expect(canvas.queryByText(/1th notice/)).toBeNull()
    await expect(canvas.getByText(/2th notice/)).toBeVisible()
  },
}

/** No claim at all, with Edit to set one. */
export const Empty: Story = {
  args: {
    entries: [],
    empty: "No claim yet.",
    children: (
      <div>
        <Button variant="outline" size="xs">
          Edit
        </Button>
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No claim yet.")).toBeVisible()
  },
}
