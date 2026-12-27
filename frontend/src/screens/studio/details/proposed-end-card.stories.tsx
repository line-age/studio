import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { Button } from "@/components/ui/button"

import { ProposedEndCard } from "./proposed-end-card"

/** A proposed link to a line traced as gone, opened in Details (Figma board H, `513:6581`). */
const meta = {
  title: "Studio/Details/ProposedEndCard",
  component: ProposedEndCard,
  decorators: [
    (Story) => (
      <div className="w-70">
        <Story />
      </div>
    ),
  ],
  args: {
    label: "Same as",
    says: "Ends this section",
    score: 0.92,
    proposer: "stitch",
    citations: [
      {
        source: "Trunk gas lines map, 1953",
        role: "map_shows",
        sourceKind: "map_sheet",
        asOf: "1953",
        locator: "grid ref. B-8",
      },
      {
        source: "Trunk gas lines map, 1955",
        role: "map_omits",
        sourceKind: "map_sheet",
        asOf: "1955",
        locator: "grid ref. B-8",
      },
    ],
    note: "Confirming ends this section at the 1955 map and keeps both lines' sources. Rejecting leaves it with no end.",
  },
} satisfies Meta<typeof ProposedEndCard>

export default meta
type Story = StoryObj<typeof meta>

/** An end a person decides here: both maps, then the buttons. */
export const Decided: Story = {
  name: "Decided here",
  args: {
    children: (
      <div className="flex items-center gap-1.5">
        <Button size="xs">Confirm</Button>
        <Button size="xs" variant="outline">
          Reject
        </Button>
      </div>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Ends this section")).toBeVisible()
    await expect(canvas.getByText("score 0.92")).toBeVisible()
    const maps = canvas.getAllByRole("listitem")
    await expect(maps[0]).toHaveTextContent(
      "Shown on Trunk gas lines map, 1953"
    )
    await expect(maps[1]).toHaveTextContent("Not on Trunk gas lines map, 1955")
    await expect(canvas.getByText("Proposed by stitch")).toBeVisible()
    await expect(canvas.getByRole("button", { name: "Confirm" })).toBeVisible()
  },
}

/** A cut, which is not decided here: its reason and no buttons. */
export const NotDecided: Story = {
  name: "Not decided here",
  args: {
    label: "Overlaps",
    says: "Covers part of this section",
    score: 0.71,
    note: "Confirming would cut this section in two. It cannot be decided here yet: the cut cannot be made at the proposed place.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Covers part of this section")).toBeVisible()
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}

/** No tool is named and no map is read yet: the card still says what it is. */
export const Bare: Story = {
  args: { proposer: undefined, citations: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("list")).toBeNull()
    await expect(canvas.queryByText(/Proposed by/)).toBeNull()
  },
}
