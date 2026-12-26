import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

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
  madeAt: "2026-12-03",
  foundBy: "example-cite",
  replaced: [],
  citations: [citation(9)],
}

/** A fact opened in place under its row (Figma `387:3378`). */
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

/**
 * Accepted first, then the proposed one; each says its value and shows its
 * sources' words, two at most until "Show 3 more sources".
 */
export const TwoClaims: Story = {
  name: "Two claims",
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("16 in")).toBeVisible()
    await expect(canvas.getByText("18 in")).toBeVisible()
    await expect(canvas.getByText(/1th notice/)).toBeVisible()
    await expect(canvas.getAllByRole("listitem")).toHaveLength(3)
    await userEvent.click(
      canvas.getByRole("button", { name: "Show 3 more sources" })
    )
    await expect(canvas.getAllByRole("listitem")).toHaveLength(6)
  },
}

/** One claim whose value the row above says: only its source. */
export const OneClaim: Story = {
  name: "One claim",
  args: {
    entries: [{ ...cited, citations: [citation(1)] }],
    said: "16 in",
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("16 in")).toBeNull()
    await expect(canvas.getByText("Cited")).toBeVisible()
    await expect(canvas.getByText(/1th notice/)).toBeVisible()
  },
}

/** A map that does not show the line says "Not on", whatever its words. */
export const NotOnAMap: Story = {
  name: "Not on a map",
  args: {
    entries: [{ ...cited, citations: [{ ...citation(1), role: "map_omits" }] }],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent(
      "Not on Plains Gas Review, 1931"
    )
  },
}

/**
 * A proposed claim opened (Figma `224:1508`, frame A): its source, who found
 * it and when, then what decides it, given its place among the proposed.
 */
export const ProposalOpen: Story = {
  name: "Proposal open",
  args: {
    decide: fn((entry: ClaimEntry, index: number) => (
      <div className="flex gap-1.5">
        <Button size="xs">Accept</Button>
        <Button size="xs" variant="outline">
          Reject
        </Button>
        <span className="sr-only">
          {entry.value} is proposal {index}
        </span>
      </div>
    )),
  },
  play: async ({ args, canvas }) => {
    await expect(
      canvas.getByText("Found by example-cite, 3 Dec 2026")
    ).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Accept" })).toBeVisible()
    await expect(canvas.getByText("18 in is proposal 0")).toBeInTheDocument()
    await expect(args.decide).toHaveBeenCalled()
  },
}

/** A found claim a person accepted: who accepted it and when, then who found it. */
export const AcceptedFind: Story = {
  name: "Accepted find",
  args: {
    entries: [
      {
        ...proposed,
        state: "accepted",
        acceptedBy: "You",
        acceptedAt: "2026-12-18T12:02:00Z",
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(
        "Accepted by you, 18 Dec 2026. Found by example-cite, 3 Dec 2026."
      )
    ).toBeVisible()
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
