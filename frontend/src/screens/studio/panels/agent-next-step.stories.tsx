import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import type { AgentStatement } from "@/data/agent/answer"
import { inStudio, type CardStoryArgs } from "@/test/studio-story"

import { WaysTaken } from "./agent-cards"
import { AgentStatementView } from "./agent-statement"

/**
 * What can be done next under a line of an answer (Figma section 34, board
 * A): stock buttons, not a card. Search and Add ask the Agent for the card
 * that acts; Show and Set are Studio's own. On the invented test network.
 */
type Args = React.ComponentProps<typeof AgentStatementView> &
  CardStoryArgs & { taken?: string[] }

const unknownOwner: AgentStatement = {
  kind: "unknown",
  text: "Store holds no owner for S-0004.",
  refs: [],
  way: [
    {
      id: "w-1",
      kind: "search",
      label: "Search our sources for the owner",
      section_id: "s-4",
      attribute: "owner",
    },
  ],
}

const meta = {
  title: "Studio/Agent/Cards/NextStep",
  component: AgentStatementView,
  decorators: [
    (Story, { args }) => (
      <WaysTaken value={new Set((args as Args).taken ?? [])}>
        <Story />
      </WaysTaken>
    ),
    inStudio(),
  ],
  args: {
    statement: unknownOwner,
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

/** An Unknown cite can look for: Search brings the search card; nothing runs. */
export const Search: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Search our sources for the owner" })
    )
    await expect(args.onAsk).toHaveBeenCalledWith(
      "Search our sources for the owner"
    )
  },
}

/** A fact cite does not look for: set by hand, with a source. */
export const SetByHand: Story = {
  name: "Set by hand",
  args: {
    statement: {
      kind: "unknown",
      text: "Store holds no operator for S-0004.",
      refs: [],
      way: [
        {
          id: "w-2",
          kind: "set",
          label: "Set the operator",
          section_id: "s-4",
          attribute: "operator",
        },
      ],
    },
  },
}

/** A pipeline the section may belong to: Add brings the change card. */
export const PipelineLead: Story = {
  name: "Pipeline lead",
  args: {
    statement: {
      kind: "lead",
      rule: "pipeline_candidate",
      text: "May be part of North line. A lead, not a fact.",
      note: "S-0001 is drawn touching it and is in North line. Drawn lines touching do not prove the pipes joined; you decide.",
      refs: [],
      way: [
        {
          id: "w-3",
          kind: "add",
          label: "Add to North line",
          section_id: "s-4",
          pipeline_id: "p-1",
        },
        { id: "w-4", kind: "show", label: "Show S-0001", section_id: "s-1" },
      ],
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getByText("May be part of North line. A lead, not a fact.")
    ).toBeVisible()
    await expect(canvas.getByText(/you decide\.$/)).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Show S-0001" }))
    await expect(args.open).toHaveBeenCalledWith({ type: "feature", id: "s-1" })
    await expect(args.onAsk).not.toHaveBeenCalled()
  },
}

/** Pressed: the line keeps its words, the card it brought is below it. */
export const Taken: Story = {
  args: { taken: ["w-1"] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}
