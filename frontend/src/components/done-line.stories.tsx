import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { DoneAction, DoneLine, DoneMark } from "./done-line"
import { Legend } from "./legend"
import { QuotedWords } from "./quoted-words"
import { StepDetails } from "./step-details"

/**
 * What the Agent did (Figma DoneLine, `8:861`, its seven kinds). All words
 * are invented.
 */
const meta = {
  title: "Studio/Agent/Chat/DoneLine",
  component: DoneLine,
  parameters: { width: "chat" },
} satisfies Meta<typeof DoneLine>

export default meta
type Story = StoryObj<typeof meta>

const search = [
  { label: "Looked for", value: "Diameter" },
  { label: "Years", value: "1946 to 1953" },
  { label: "Towns", value: "Pell Creek, Orrin" },
  { label: "Searched", value: "The web · 5 sources read" },
  { label: "Found", value: "2 findings, 1 lead" },
]

/** Opens: what it read, opening to the list. */
export const Opens: Story = {
  args: {
    sentence: "Read the section and its pipeline",
    details: (
      <StepDetails
        rows={[
          { label: "Section", value: "Pell Creek to Orrin · GS-0413" },
          { label: "Pipeline", value: "Harlow to Dunmere trunk" },
        ]}
      />
    ),
  },
  play: async ({ canvas, userEvent }) => {
    const line = canvas.getByRole("button", {
      name: "Read the section and its pipeline",
    })
    await expect(line).toHaveAttribute("aria-expanded", "false")
    await userEvent.click(line)
    await expect(line).toHaveAttribute("aria-expanded", "true")
    await waitFor(() =>
      expect(canvas.getByText("Harlow to Dunmere trunk")).toBeVisible()
    )
  },
}

/** Search finished: the map icon; it opens to what the search was given. */
export const SearchFinished: Story = {
  name: "Search finished",
  args: {
    icon: "map",
    sentence: "Searched the web · 2 found · 3 min",
    details: <StepDetails rows={search} />,
    defaultOpen: true,
  },
}

/** Undo: a change to the view, with the word that puts it back. */
export const Undo: Story = {
  args: {
    sentence: "Showing Unplaced · 41 sections · 6 groups",
    word: <DoneAction onClick={fn()}>Undo</DoneAction>,
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }))
  },
}

/** Select: a set found by a question, offered. */
export const Select: Story = {
  args: {
    sentence: "2 sections found",
    word: <DoneAction onClick={fn()}>Select</DoneAction>,
  },
}

/** Proposed: a finding written as a proposal, the word in purple. */
export const Proposed: Story = {
  args: {
    sentence: "Diameter 18 in · Trade journal, 1953",
    word: <DoneMark tone="proposed">Proposed</DoneMark>,
    details: (
      <QuotedWords
        quote="an 18-inch line now serves Orrin from Pell Creek"
        source="Trade journal, 1953 · p. 88 · 4 of 5 checks passed"
      />
    ),
  },
}

/** Saved: a change the person approved. */
export const Saved: Story = {
  args: {
    sentence: "Made a pipeline from 6 sections",
    word: <DoneMark tone="saved">Saved</DoneMark>,
  },
}

/** Cannot or stopped: plain grey, one next step. */
export const CannotOrStopped: Story = {
  name: "Cannot or stopped",
  args: {
    sentence: "Stopped. Nothing was spent after that.",
    word: <DoneAction onClick={fn()}>Search again</DoneAction>,
  },
}

/** Coloured the map: the legend sits under the line. */
export const WithLegend: Story = {
  name: "With a legend",
  args: {
    sentence: "Coloured 41 sections by First seen",
    word: <DoneAction onClick={fn()}>Undo</DoneAction>,
    children: (
      <Legend
        keys={[
          { colour: "var(--color-primary)", label: "1929" },
          { colour: "var(--color-state-cited)", label: "1931" },
        ]}
      />
    ),
  },
}

/** Each tool's done line carries the tool's icon (Figma `127:368`). */
export const ToolIcons: Story = {
  name: "Tool icons",
  args: { sentence: "" },
  render: () => (
    <div className="flex flex-col gap-2">
      <DoneLine
        icon="filter"
        sentence="Filtered: near Tulsa, no owner · 23 of 2,324"
        word={<DoneAction onClick={fn()}>Undo</DoneAction>}
      />
      <DoneLine
        icon="chart"
        sentence="Counted from the records: 1955 edition, km as drawn"
      />
      <DoneLine
        icon="journal"
        sentence="Searched 3 journals, 1929 to 1931: 81 passages"
      />
      <DoneLine
        icon="history"
        sentence="Read 3 changes to Owner, from the claims"
      />
    </div>
  ),
  play: async ({ canvas }) => {
    await waitFor(() =>
      expect(canvas.getByText(/Counted from the records/)).toBeVisible()
    )
  },
}
