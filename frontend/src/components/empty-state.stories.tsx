import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { EmptyState } from "./empty-state"

/**
 * What an empty place says: one sentence of three kinds (Figma section 41,
 * board G).
 */
const meta = {
  title: "Feedback/EmptyState",
  component: EmptyState,
  parameters: { width: "panel-right" },
  args: { kind: "no-matches", query: "zz" },
} satisfies Meta<typeof EmptyState>

export default meta
type Story = StoryObj<typeof meta>

/** A search found nothing: it says what was typed, and is announced. */
export const NoMatches: Story = {
  name: "No matches",
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Nothing matches “zz”."
    )
  },
}

/** The filters are on and the search finds nothing inside them. */
export const NoMatchesInsideFilters: Story = {
  name: "No matches, inside the filters",
  args: { kind: "no-matches", query: " Birch ", insideFilters: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Nothing inside the filters matches “Birch”."
    )
  },
}

/** Nothing typed, and the filters leave nothing. */
export const FiltersLeaveNothing: Story = {
  name: "The filters leave nothing",
  args: { kind: "no-matches", query: "", insideFilters: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Nothing matches the filters."
    )
  },
}

/** A list empty until someone adds to it, then how. */
export const NothingYet: Story = {
  name: "Nothing yet",
  args: {
    kind: "nothing-yet",
    things: "sections",
    children: "Add one by its code or name, or pick it on the map.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/^No sections yet\. Add one/)).toBeVisible()
  },
}

/** Studio cannot do this here yet. */
export const NotOffered: Story = {
  name: "Not offered",
  args: { kind: "not-offered" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not editable yet.")).toBeVisible()
  },
}
