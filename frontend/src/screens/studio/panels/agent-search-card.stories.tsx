import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { PAGES, foundOn } from "@/test/citation-examples"
import { inStudio, type CardStoryArgs } from "@/test/studio-story"

import { AgentSearchCard } from "./agent-search-card"

/**
 * A search of our journals, offered before it runs (Figma `132:433`), on the invented test network. Only Search spends; the card follows it.
 */
type Args = React.ComponentProps<typeof AgentSearchCard> & CardStoryArgs

const meta = {
  title: "Studio/Agent/Cards/SearchCard",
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
      searchable: ["owner", "diameter", "status", "operator", "name"],
      name: "Alder to Birch line",
      years: [1931, 1932],
      places: ["Alder", "Birch"],
      from_line: true,
      ready: true,
      years_basis: { kind: "maps", first: 1932, without: 1926, asked: [] },
      ruled_out: [],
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

/** Ready: facts, years and towns are chips to change; nothing runs until Search. */
export const Ready: Story = {
  play: async ({ canvas, userEvent, args, step }) => {
    await step("Taking a town off spends nothing", async () => {
      await userEvent.click(
        canvas.getByRole("button", { name: "Remove Birch" })
      )
      await expect(args.onStart).not.toHaveBeenCalled()
    })
    await step("Search starts it", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Search" }))
      await expect(args.onStart).toHaveBeenCalledWith("search-1", {
        places: ["Alder"],
      })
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

/** No earlier map to count back from: cite reads the five years up to the first one. */
export const NoEarlierMap: Story = {
  name: "No earlier map",
  args: {
    offer: {
      ...meta.args.offer,
      years: [],
      years_basis: { kind: "open", first: 1929, without: null, asked: [] },
    },
  },
}

const STEPS = [
  "Found 23 pages that name Alder or Birch",
  "Reading Example Gazette 1931-04-12",
  "Checking a quote on page 52",
  "Reading Example Gazette 1932-01-09",
  "Reading page 14 of 23",
]

/** Searching: the card with cite's latest lines, the running one last; Stop ends it. */
export const Searching: Story = {
  args: {
    run: {
      state: "searching",
      steps: STEPS,
      journals: { passages: 463, listed: 10, pages: [] },
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    await expect(
      canvas.getByText("463 passages · 10 pages listed")
    ).toBeVisible()
    await expect(canvas.getByText("Reading page 14 of 23")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Stop" }))
    await expect(args.onStop).toHaveBeenCalled()
  },
}

/** Done: what was found, each to accept, then how much matched and the pages listed. */
export const Done: Story = {
  args: {
    run: {
      state: "done",
      statements: [
        foundOn(),
        foundOn({ handle: "F2", attribute: "diameter", value: "16-inch" }),
        {
          kind: "search_step",
          text: "Searched our journals: 81 passages, 2 pages listed, 1 opened.",
          refs: [],
          journals: { passages: 81, listed: 2, opened: 1, pages: PAGES },
        },
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.getByRole("checkbox", { name: "Diameter: 16-inch" })
    ).toBeVisible()
    await userEvent.click(
      canvas.getByRole("button", { name: "Show the 2 pages" })
    )
    await expect(await canvas.findByText("Opened")).toBeVisible()
  },
}

/** Pages mention it and none gave the fact: they stay listed, with the ways on. */
export const PagesWithoutTheFact: Story = {
  name: "Nothing found, pages listed",
  args: {
    run: {
      state: "done",
      statements: [
        {
          kind: "search_step",
          text: "2 pages listed from our journals mention its name or towns for 1931 to 1932, but none gave the owner.",
          refs: [],
          journals: { passages: 81, listed: 2, opened: 2, pages: PAGES },
        },
      ],
    },
  },
}

/** No page mentions it for those years: it does not say no evidence exists. */
export const NoPage: Story = {
  name: "Nothing found, no page",
  args: {
    run: {
      state: "done",
      statements: [
        {
          kind: "search_step",
          text: "No page in our journals mentions its name or towns for 1931 to 1932.",
          refs: [],
          journals: { passages: 0, listed: 0, opened: 0, pages: [] },
        },
      ],
    },
  },
}

/** Failed: one line, and Try again puts the request back in the box. */
export const Failed: Story = {
  args: {
    run: {
      state: "failed",
      text: "Our journals could not be reached. Nothing was searched and nothing was changed.",
    },
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }))
    await expect(args.onDraft).toHaveBeenCalledWith(
      "Search our sources for the owner again"
    )
    await expect(args.onStart).not.toHaveBeenCalled()
  },
}

/** Stopped: nothing found, nothing written. */
export const Stopped: Story = { args: { run: { state: "stopped" } } }

/** Not now: grey, nothing spent. */
export const NotNow: Story = {
  name: "Not now",
  args: { outcome: { state: "declined" } },
}
