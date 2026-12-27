import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import {
  BEFORE,
  DONE,
  GIVEN,
  PAGES,
  QUERIES,
  RUNNING,
} from "@/test/citation-examples"

import { SearchCard } from "./search-card"

/**
 * The citation search card (Figma `132:437`, `132:774`): one search for one
 * fact of one section, from the request to the end. Invented data.
 */
const meta = {
  title: "Studio/Agent/Citation/SearchCard",
  component: SearchCard,
  parameters: { width: "chat" },
  args: {
    state: "request",
    fact: "Owner",
    section: "Pell Creek to Orrin",
    code: "GS-0413",
    value: null,
    given: GIVEN,
    givenLine: "1947 to 1950 · 3 towns",
    place: BEFORE,
    status: "Waits for you",
    note: "Nothing runs until you press Search",
    onSearch: fn(),
    onNotNow: fn(),
    onStop: fn(),
    onWay: fn(),
  },
} satisfies Meta<typeof SearchCard>

export default meta
type Story = StoryObj<typeof meta>

/** The request: what is given and where it looks; nothing runs until Search. */
export const Request: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByText("Unknown")).toBeVisible()
    await expect(canvas.getByText("Paid")).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Search" }))
    await expect(args.onSearch).toHaveBeenCalledOnce()
  },
}

/** Searching: the latest three lines, the running one last; Show all for every step. */
export const Searching: Story = {
  args: {
    state: "searching",
    place: RUNNING,
    status: "Searching",
    allSteps: 4,
    note: "You can keep asking while it runs",
  },
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.queryByText("Our corpus of the journals: searched, 2 pages listed")
    ).toBeNull()
    await userEvent.click(
      canvas.getByRole("button", { name: "Show all 4 steps" })
    )
    await expect(
      canvas.getByText("Our corpus of the journals: searched, 2 pages listed")
    ).toBeVisible()
  },
}

/** Done: the title in the past, the counts and the pages; the sources are below on their own cards. */
export const Done: Story = {
  args: {
    state: "done",
    place: DONE,
    status: "1 passage",
    summary: "1 passage found, below.",
    note: "The source is below, on its own card",
  },
  play: async ({ canvas, userEvent, step }) => {
    await expect(
      canvas.getByRole("region", { name: "Found a source: Owner" })
    ).toBeVisible()
    await step("The pages listed open under the counts", async () => {
      await userEvent.click(
        canvas.getByRole("button", { name: "Show the 2 pages" })
      )
      await expect(
        await canvas.findByRole("link", { name: /^Open .*, p\. 41/ })
      ).toBeVisible()
    })
    await step("A page's other words fold under it", async () => {
      await userEvent.click(canvas.getByRole("button", { name: /^2 more/ }))
      await expect(await canvas.findByText(/a camp near/)).toBeVisible()
    })
  },
}

/** Nothing found: says what was searched, and the ways on each open a new request. */
export const NothingFound: Story = {
  name: "Nothing found",
  args: {
    state: "nothing",
    status: "Nothing found",
    place: {
      ...DONE,
      pages: PAGES.slice(1),
      note: "4 passages · 1 page listed · 1 opened",
    },
    summary:
      "1 page listed from our journals mentions its name or towns for 1947 to 1950, but it did not give the owner.",
    ways: ["Widen the years", "Change towns", "Set it by hand"],
    note: "The section stays Unknown",
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Widen the years" })
    )
    await expect(args.onWay).toHaveBeenCalledWith("Widen the years")
  },
}

/** Nothing found on weak leads: every question asked is listed under the pages. */
export const NothingFoundWhatWasAsked: Story = {
  name: "Nothing found, what was asked",
  args: {
    state: "nothing",
    status: "Nothing found",
    place: {
      ...DONE,
      pages: PAGES.slice(1),
      queries: QUERIES,
      note: "136 passages · 1 page listed · 1 opened · weak leads",
    },
    summary:
      "1 page listed from our journals mentions its name or towns for 1947 to 1950, but it did not give the owner. Only a town's name alone found these pages, so most will be about something else.",
    ways: ["Widen the years", "Change towns"],
    note: "What was searched is above.",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Asked our journals")).toBeVisible()
    await expect(
      canvas.getByText("Pell Creek with Orrin, in one passage")
    ).toBeVisible()
    await expect(canvas.getByText("A town alone")).toBeVisible()
  },
}

/** Stopped by the person: the counts that had arrived stay, and no list. */
export const Stopped: Story = {
  args: {
    state: "stopped",
    status: "Stopped",
    place: { note: "81 passages · 2 pages listed" },
    summary: "Stopped. Nothing was found and nothing was written.",
    ways: ["Search again"],
    note: "Nothing was written",
  },
}

/** Failed: in plain words, with no counts and no list. */
export const Failed: Story = {
  args: {
    state: "failed",
    status: "Failed",
    place: { note: "" },
    summary:
      "Our journals could not be reached. Nothing was searched and nothing was changed.",
    ways: ["Try again"],
    note: "Nothing was written",
  },
}
