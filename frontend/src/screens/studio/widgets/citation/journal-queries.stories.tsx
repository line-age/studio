import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { QUERIES } from "@/test/citation-examples"

import { JournalQueries } from "./journal-queries"

/**
 * What a search asked our journals, each question with what it matched
 * (Figma `623:1270`). Invented data.
 */
const meta = {
  title: "Studio/Agent/Citation/JournalQueries",
  component: JournalQueries,
  parameters: { width: "chat" },
  args: { queries: QUERIES },
} satisfies Meta<typeof JournalQueries>

export default meta
type Story = StoryObj<typeof meta>

/** Code asked first, then the Agent from what it read: both are listed. */
export const CodeThenAgent: Story = {
  name: "Code, then the Agent",
  play: async ({ canvas }) => {
    const rows = canvas.getAllByRole("listitem")
    await expect(rows).toHaveLength(5)
    await expect(rows[0]).toHaveTextContent(
      "Pell Creek with Orrin, in one passage3 passages"
    )
    await expect(rows[3]).toHaveTextContent(
      "Harlow Gas Company with Pell Creek, 1947 to 19502 passages"
    )
    await expect(rows[4]).toHaveTextContent(
      "Harlow Gas Company or Harlow Gas Co., not Texas, 1942 to 19551 passage"
    )
    await expect(
      canvas.getByText(
        "The first 3 before any page was read; the last 2 by the Agent, from what it read."
      )
    ).toBeVisible()
  },
}

/** Only code asked: the search ended before the Agent asked anything. */
export const CodeOnly: Story = {
  name: "Code only",
  args: {
    queries: [
      ...QUERIES.slice(0, 2),
      { ...QUERIES[1], step: "wider_years", years: [1942, 1955], passages: 0 },
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("A town with a word for a line, 1942 to 1955")
    ).toBeVisible()
    await expect(
      canvas.getByText("Asked before any page was read.")
    ).toBeVisible()
  },
}

/** Only the Agent's questions, as in a search whose first step is not kept. */
export const AgentOnly: Story = {
  name: "The Agent only",
  args: { queries: QUERIES.slice(3, 4) },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText("Asked by the Agent from what it read.")
    ).toBeVisible()
  },
}

/** One of each: the note counts in words. */
export const OneEach: Story = {
  name: "One of each",
  args: { queries: [QUERIES[0], QUERIES[3]] },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(
        "The first one before any page was read; the last one by the Agent, from what it read."
      )
    ).toBeVisible()
  },
}

/** Many words, any one of which was enough: two are named, the rest counted. */
export const ManyWords: Story = {
  name: "Many words",
  args: {
    queries: [
      {
        ...QUERIES[3],
        together: [["Pell Creek"], ["pipe line", "gas line", "trunk line"]],
      },
    ],
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(
        "Pell Creek with pipe line, gas line or 1 more, 1947 to 1950"
      )
    ).toBeVisible()
  },
}

/** Nothing asked: nothing is drawn. */
export const None: Story = {
  args: { queries: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Asked our journals")).toBeNull()
  },
}
