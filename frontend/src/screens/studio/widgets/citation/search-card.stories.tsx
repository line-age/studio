import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { BEFORE, DONE, GIVEN, RUNNING } from "@/test/citation-examples"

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
    places: BEFORE,
    status: "Waits for you",
    note: "Nothing runs until you press Search",
    onSearch: fn(),
    onNotNow: fn(),
    onStop: fn(),
    onWay: fn(),
    onStopAfterJournals: fn(),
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

/** Not decided by the owner: stop after the journals if they answer. */
export const RequestStopAfterJournals: Story = {
  name: "Request, stop after the journals (not decided)",
  args: { stopAfterJournals: true },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("switch", {
        name: "Stop after the journals if they answer",
      })
    )
    await expect(args.onStopAfterJournals).toHaveBeenCalledWith(false)
  },
}

/** Searching: the latest three lines, the running one last; Show all for every step. */
export const Searching: Story = {
  args: {
    state: "searching",
    places: RUNNING,
    status: "1:12",
    allSteps: 14,
    note: "You can keep asking while it runs",
  },
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.queryByText("Searched 3 listed sources for Pell Creek")
    ).toBeNull()
    await userEvent.click(
      canvas.getByRole("button", { name: "Show all 14 steps" })
    )
    await expect(
      canvas.getByText("Searched 3 listed sources for Pell Creek")
    ).toBeVisible()
  },
}

/** Done: the title in the past, one line per place, the sources below on their own cards. */
export const Done: Story = {
  args: {
    state: "done",
    places: DONE,
    status: "2 sources · 1 lead",
    summary: "1 passage names the owner and passed 4 of 5 checks",
    note: "The sources are below, each on its own card",
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("region", { name: "Found a source: Owner" })
    ).toBeVisible()
    await expect(canvas.queryByRole("button")).toBeNull()
  },
}

/** Nothing found: says what was searched, and the ways on each open a new request. */
export const NothingFound: Story = {
  name: "Nothing found",
  args: {
    state: "nothing",
    status: "3 min 40 s",
    places: [
      {
        name: "Our journals",
        count: "81 passages",
        note: "6 read. None names an owner",
      },
      {
        name: "The web",
        count: "12 sources",
        note: "3 pages name the line, none says whose it was",
      },
    ],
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

/** Stopped by the person: what was read is kept. Go on is not decided by the owner. */
export const Stopped: Story = {
  name: "Stopped (Go on not decided)",
  args: {
    state: "stopped",
    status: "1:40",
    places: [
      {
        name: "Our journals",
        count: "81 passages",
        note: "6 read. No owner named; 2 leads",
      },
      {
        name: "The web",
        count: "stopped at source 5 of 12",
        note: "Stopped by you",
      },
    ],
    summary: "Stopped by you. What was read is kept; nothing was written",
    ways: ["Go on from source 5"],
    note: "2 leads below",
  },
}

/** Failed: in plain words, and that nothing was spent or changed. */
export const Failed: Story = {
  args: {
    state: "failed",
    status: "0:20",
    places: [
      {
        name: "Our journals",
        count: "81 passages",
        note: "6 read. No owner named; 2 leads",
      },
      { name: "The web", note: "did not start" },
    ],
    summary:
      "Couldn't reach the search. Nothing was spent and nothing was changed",
    ways: ["Try the web again"],
    note: "2 leads below",
  },
}
