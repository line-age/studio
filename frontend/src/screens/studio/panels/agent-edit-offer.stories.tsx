import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { AgentStatement } from "@/data/agent/answer"
import { inStudio, type CardStoryArgs } from "@/test/studio-story"

import { useStudio } from "../studio-store"
import { AgentStatementView } from "./agent-statement"

/**
 * The Edit form the Agent filled in from the person's words (Figma section
 * 36, board B): a line with one button, since opening the window writes
 * nothing. On the invented test network: S-0001 holds 12 in, S-0002 nothing.
 */
type Args = React.ComponentProps<typeof AgentStatementView> & CardStoryArgs

const NOTE =
  "Open it, check it, add the source and save. Nothing is changed until you save."

const offer = (
  sectionId: string,
  name: string,
  value: string
): AgentStatement => ({
  kind: "edit_offer",
  text: `I filled in the Edit form: diameter ${value} for ${name}.`,
  note: NOTE,
  refs: [],
  edit: {
    target: "sections",
    feature_ids: [sectionId],
    attribute: "diameter",
    value,
  },
})

const meta = {
  title: "Studio/Agent/Cards/EditOffer",
  component: AgentStatementView,
  decorators: [
    (Story) => (
      <div className="w-104">
        <Story />
      </div>
    ),
    inStudio(),
  ],
  args: {
    statement: offer("s-2", "Birch to Cedar", "20 in"),
    name: () => null,
    open: fn(),
    onReport: fn(),
    onStart: fn(),
    onStop: fn(),
    onAsk: fn(),
    onDraft: fn(),
  },
} satisfies Meta<Args>

export default meta
type Story = StoryObj<Args>

/** Not saved yet: the button opens the form with the value filled in. */
export const Current: Story = {
  beforeEach: () => {
    useStudio.setState({ editing: null })
  },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(NOTE)).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", { name: "Fill in the edit" })
    )
    await expect(useStudio.getState().editing).toEqual({
      kind: "edit-sections",
      sectionIds: ["s-2"],
      prefill: { Diameter: "20 in" },
    })
  },
}

/** Saved: the section holds the value, so the line goes past, its button gone. */
export const Past: Story = {
  args: { statement: offer("s-1", "Alder to Birch", "12 in") },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}

/** From a thread written before the line had a note: the whole sentence, one line. */
export const WithoutNote: Story = {
  args: {
    statement: {
      ...offer("s-2", "Birch to Cedar", "20 in"),
      text: `I filled in the Edit form: diameter 20 in for Birch to Cedar. ${NOTE}`,
      note: null,
    },
  },
}
