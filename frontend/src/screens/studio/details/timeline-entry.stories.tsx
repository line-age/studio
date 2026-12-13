import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { TimelineEntry } from "./timeline-entry"

/** One change in History (Figma TimelineEntry, `8:584`). */
const meta = {
  title: "Studio/Details/TimelineEntry",
  component: TimelineEntry,
  decorators: [
    (Story) => (
      <ol className="w-74 bg-background p-3.5">
        <Story />
      </ol>
    ),
  ],
  args: {
    kind: "person",
    who: "Reviewer One",
    verb: "set",
    fact: "Owner",
    thing: "Calder Valley",
    value: "Calder Valley Gas Co.",
    time: "12:40",
  },
} satisfies Meta<typeof TimelineEntry>

export default meta
type Story = StoryObj<typeof meta>

/** A person set a fact: who, the verb in grey, the fact, the thing, the value. */
export const PersonSet: Story = {
  name: "Person set",
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent(
      "Reviewer One set Owner on Calder Valley"
    )
    await expect(canvas.getByText("Calder Valley Gas Co.")).toBeVisible()
  },
}

/** The Agent proposed a value, with the Agent's mark. */
export const AgentProposed: Story = {
  name: "Agent proposed",
  args: {
    kind: "agent",
    who: "The Agent",
    verb: "proposed",
    fact: "Diameter",
    thing: "Harlow to Brecken",
    value: "18 in",
    time: "11:05",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("proposed")).toBeVisible()
  },
}

/** Sections moved: no fact and no value, where they went. */
export const SectionsAdded: Story = {
  name: "Sections added",
  args: {
    kind: "sections",
    who: "Reviewer Two",
    verb: "added",
    fact: undefined,
    thing: "Calder Jct to Ostler",
    to: "Calder Valley",
    value: undefined,
    time: "12:30",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent(
      "Reviewer Two added Calder Jct to Ostler to Calder Valley"
    )
  },
}

/** Another change of the day follows: the rail runs on to it. */
export const Joined: Story = {
  args: { joined: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("12:40")).toBeVisible()
  },
}
