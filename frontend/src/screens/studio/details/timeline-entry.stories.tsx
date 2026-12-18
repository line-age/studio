import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { CitationLine } from "./citation-line"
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

/**
 * A person accepted what a tool found: said by who accepted it, the check
 * mark, the time of the accept; who found it and when under the value.
 */
export const AcceptedFind: Story = {
  name: "Accepted find",
  args: {
    kind: "accepted",
    who: "Reviewer One",
    verb: "accepted",
    fact: "Diameter",
    thing: "Harlow to Brecken",
    value: "18 in",
    found: "Found by example-cite, 3 Dec 2026",
    time: "21:02",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent(
      "Reviewer One accepted Diameter on Harlow to Brecken"
    )
    await expect(
      canvas.getByText("Found by example-cite, 3 Dec 2026")
    ).toBeVisible()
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
    toVerb: "to",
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

/** A claim with no one recorded: the sentence starts with the fact; its citations as link lines. */
export const ClaimRecorded: Story = {
  name: "Claim recorded",
  args: {
    kind: "recorded",
    who: undefined,
    verb: "recorded",
    fact: "Status",
    thing: "Marsh Fork to Calder Jct",
    value: "In operation",
    period: "In 1934",
    time: undefined,
    children: (
      <ol className="flex flex-col gap-0.75 py-0.5">
        <CitationLine
          number={1}
          role="States"
          source="Plains Gas Review, 1936"
          where="p. 215"
          href="https://example.org/plains-gas-review/1936"
        />
      </ol>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")[0]).toHaveTextContent(
      "Status recorded on Marsh Fork to Calder Jct"
    )
    await expect(
      canvas.getByRole("link", { name: "Plains Gas Review, 1936" })
    ).toHaveAttribute("href", "https://example.org/plains-gas-review/1936")
  },
}

/** A person's correction: what it replaced. */
export const Replaced: Story = {
  args: {
    who: "Reviewer Two",
    verb: "set",
    fact: "Operator",
    value: "Calder Valley Gas Co.",
    replaced: ["Calder Pipe Line Co."],
    time: undefined,
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("Replaced Calder Pipe Line Co.")
    ).toBeVisible()
  },
}

/** A link to another section: the other section opens in Details. */
export const SectionLink: Story = {
  name: "Section link",
  args: {
    kind: "sections",
    who: undefined,
    verb: "is the same section as",
    fact: undefined,
    thing: "Harlow to Brecken",
    to: (
      <button type="button" className="text-link hover:underline">
        Harlow to Brecken, earlier route
      </button>
    ),
    value: undefined,
    time: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("listitem")[0]).toHaveTextContent(
      "Harlow to Brecken is the same section as Harlow to Brecken, earlier route"
    )
    await expect(
      canvas.getByRole("button", { name: "Harlow to Brecken, earlier route" })
    ).toBeVisible()
  },
}
