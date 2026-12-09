import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { inStudio, type CardStoryArgs } from "@/test/studio-story"

import { AgentSearchCard } from "./agent-search-card"

/**
 * A search of our sources, offered before it runs (Figma section 29, board
 * A), on the invented test network. Only Search spends; the card follows it.
 */
type Args = React.ComponentProps<typeof AgentSearchCard> & CardStoryArgs

const meta = {
  title: "Studio/Agent/SearchCard",
  component: AgentSearchCard,
  decorators: [inStudio()],
  // The grey block's colours: a token question for Figma (see DecisionCard).
  parameters: { a11y: { test: "todo" } },
  args: {
    title: "Search our sources for the owner",
    offer: {
      id: "search-1",
      section_id: "s-1",
      attributes: ["owner"],
      years: [1931, 1932],
      places: ["Alder", "Birch"],
      from_line: true,
      ready: true,
      years_basis: { kind: "maps", first: 1932, without: 1926, asked: [] },
      ruled_out: [],
      web_searches: 6,
      pages: 6,
      line_type: "natural gas",
    },
    onReport: fn(),
    onStart: fn(),
    onStop: fn(),
    onAsk: fn(),
    onDraft: fn(),
  },
} satisfies Meta<Args>

export default meta
type Story = StoryObj<Args>

/** Ready: nothing runs until Search; Change towns puts words in the box. */
export const Ready: Story = {
  play: async ({ canvas, userEvent, args, step }) => {
    await step("Change towns spends nothing", async () => {
      await userEvent.click(
        canvas.getByRole("button", { name: "Change towns" })
      )
      await expect(args.onDraft).toHaveBeenCalledWith("Search by Alder, Birch")
      await expect(args.onStart).not.toHaveBeenCalled()
    })
    await step("Search starts it", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Search" }))
      await expect(args.onStart).toHaveBeenCalledWith("search-1")
    })
  },
}

/** No towns to search by: Search waits for one. */
export const NeedsTowns: Story = {
  name: "Needs towns",
  args: {
    offer: {
      id: "search-2",
      section_id: "s-4",
      attributes: ["owner"],
      years: [],
      places: [],
      from_line: false,
      ready: false,
      ruled_out: [],
      web_searches: 6,
      pages: 6,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Search" })).toBeDisabled()
  },
}

/** Towns the person named, and a value they ruled out. */
export const TownsNamed: Story = {
  name: "Towns named, one ruled out",
  args: {
    offer: {
      ...meta.args.offer,
      places: ["Cedar", "Dunmore"],
      from_line: false,
      years_basis: {
        kind: "asked",
        first: 1932,
        without: null,
        asked: [1925, 1932],
      },
      ruled_out: [
        { attribute: "owner", value: "Guessed Gas Co.", by: "asked" },
      ],
    },
  },
}

/** No earlier map to count back from: the years nearest the first one. */
export const NoEarlierMap: Story = {
  name: "No earlier map",
  args: {
    offer: {
      ...meta.args.offer,
      years: [1928, 1929],
      years_basis: { kind: "open", first: 1929, without: null, asked: [] },
    },
  },
}

const STEPS = [
  "Found 23 pages that name Alder or Birch",
  "Searching the web: Alder Birch pipe line 1931",
  "Reading Example Gazette 1931-04-12",
  "Checking a quote on page 52",
  "Reading Example Gazette 1932-01-09",
  "Reading page 14 of 23",
]

/** Searching: what it was given, cite's latest three lines; Stop ends it. */
export const Searching: Story = {
  args: { run: { state: "searching", steps: STEPS } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Stop the search" })
    )
    await expect(args.onStop).toHaveBeenCalled()
  },
}

/** Searching, every line opened inside the card. */
export const SearchingAllSteps: Story = {
  name: "Searching, all steps",
  args: { run: { state: "searching", steps: STEPS } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Latest of 6 steps. Show all" })
    )
    // The lines fade in (Figma section 32, board D).
    await waitFor(() => expect(canvas.getByText(STEPS[0])).toBeVisible())
  },
}

/** Done: what was found follows the card. */
export const Done: Story = {
  args: {
    run: {
      state: "done",
      statements: [
        { kind: "finding", text: "Found", refs: [] },
        { kind: "finding", text: "Found", refs: [] },
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Found 2 passages, below."
    )
  },
}

/** Done, with what cite did opened: each step, and the web's searches one a line. */
export const DoneWhatWasSearched: Story = {
  name: "Done, what was searched",
  args: {
    run: {
      state: "done",
      statements: [
        {
          kind: "search_step",
          text: "Our corpus of the journals: not searched, not available yet.",
          refs: [],
        },
        {
          kind: "search_step",
          text: "Searched the web, our sources only: 2 searches. Pages read: 1.",
          refs: [],
          queries: ["Alder Birch pipe line 1931", "Alder gas company 1932"],
        },
        { kind: "finding", text: "Found", refs: [] },
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Show what was searched" })
    )
    await waitFor(() =>
      expect(canvas.getByText("Alder gas company 1932")).toBeVisible()
    )
  },
}

/** Stopped: nothing found, nothing written. */
export const Stopped: Story = { args: { run: { state: "stopped" } } }

/** Not now: grey, nothing spent. */
export const NotNow: Story = {
  name: "Not now",
  args: { outcome: { state: "declined" } },
}
