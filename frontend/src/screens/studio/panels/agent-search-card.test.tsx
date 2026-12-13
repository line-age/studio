import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { agentAnswer, type AgentStatement } from "@/data/agent/answer"
import { renderInStudio } from "@/test/in-studio"

import { AgentCards, type AgentCardsValue, type SearchRun } from "./agent-cards"
import { yearsNote, yearsWords } from "./agent-search-card"
import { AgentStatementView } from "./agent-statement"

/*
 * A search offered before it runs, as a waiting row (redesign Figma,
 * WaitingRow), from the service's own invented example. Only Search starts
 * it; Not now and Change towns spend nothing; while it runs it is the
 * working line, then one done line that opens to what cite was given.
 */

const EXAMPLES = import.meta.glob(
  "../../../../../agent/contract/examples/answer-search-offer.json",
  { eager: true, import: "default" }
)
const offer = agentAnswer.parse(Object.values(EXAMPLES)[0]).statements[0]

const cards = (more: Partial<AgentCardsValue> = {}): AgentCardsValue => ({
  outcome: () => undefined,
  search: () => undefined,
  report: vi.fn(async () => undefined),
  start: vi.fn(),
  stop: vi.fn(),
  ask: vi.fn(),
  draft: vi.fn(),
  ...more,
})

async function show(statement: AgentStatement, value = cards()) {
  await renderInStudio(
    <AgentCards value={value}>
      <AgentStatementView
        statement={statement}
        name={() => null}
        open={vi.fn()}
      />
    </AgentCards>
  )
  return { user: userEvent.setup(), value }
}

const running = (run: SearchRun) => cards({ search: () => run })

const row = () => screen.getByRole("article")

/** Opens the fold of what cite will be, or was, given. */
async function openGiven(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", {
      name: /What cite will be given|^Searched the web/,
    })
  )
}

describe("a search card", () => {
  it("reads out the search, and starts it only on Search", async () => {
    const { user, value } = await show(offer)
    const it = within(row())
    expect(it.getByText("Search the web for the owner")).toBeVisible()
    expect(
      it.getByText(/^Paid · about 3 min · 1931 and 1932 · Sampleton$/)
    ).toBeVisible()
    // What will be searched and the most it may do, before the press.
    await openGiven(user)
    expect(it.getByText("The web, our list of sources only")).toBeVisible()
    expect(it.getByText(/Up to 6 searches and 6 pages\./)).toBeVisible()
    expect(value.start).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Search" }))
    expect(value.start).toHaveBeenCalledWith(offer.search!.id)
    // At once, the working line follows the search it started.
    expect(
      screen.getByRole("button", { name: "Stop the search" })
    ).toBeVisible()
  })

  it("is not run on Not now, and says so in the thread", async () => {
    const { user, value } = await show(offer)
    await user.click(screen.getByRole("button", { name: "Not now" }))
    expect(value.report).toHaveBeenCalledWith(offer.search!.id, "declined")
  })

  it("puts the towns in the message box for the person to change", async () => {
    const { user, value } = await show(offer)
    await user.click(screen.getByRole("button", { name: "Change towns" }))
    expect(value.draft).toHaveBeenCalledWith("Search by Sampleton")
  })

  it("waits for a town when there is nothing to search by", async () => {
    const { user } = await show({
      ...offer,
      search: { ...offer.search!, ready: false, places: [] },
    })
    expect(screen.getByRole("button", { name: "Search" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Change towns" })).toBeNull()
    expect(screen.getByText(/Say a town it runs through/)).toBeVisible()
    await openGiven(user)
    expect(
      screen.getByText("None. It has no name to search by either.")
    ).toBeVisible()
  })

  it("follows the search while it runs, and Stop ends it", async () => {
    const value = running({
      state: "searching",
      steps: ["Found 23 pages", "Reading page 14 of 23"],
    })
    const { user } = await show(offer, value)
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reading page 14 of 23"
    )
    expect(screen.queryByRole("article")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Stop the search" }))
    expect(value.stop).toHaveBeenCalled()
  })

  it("says it is starting before cite sends a step", async () => {
    await show(offer, running({ state: "searching", steps: [] }))
    expect(screen.getByRole("status")).toHaveTextContent(
      "Searching our sources for the owner"
    )
  })

  it.each<[SearchRun, string]>([
    [
      { state: "done", statements: [] },
      "Searched the web for the owner · nothing found",
    ],
    [
      {
        state: "done",
        statements: [
          { kind: "finding", text: "", refs: [] },
          { kind: "finding", text: "", refs: [] },
        ],
      },
      "Searched the web for the owner · 2 passages found",
    ],
    [
      {
        state: "done",
        statements: [{ kind: "finding", text: "", refs: [] }],
      },
      "Searched the web for the owner · 1 passage found",
    ],
    [
      { state: "stopped" },
      "Stopped. Nothing was found and nothing was written.",
    ],
    [
      { state: "refused", text: "A search is already running." },
      "Not run. A search is already running.",
    ],
  ])("closes with what came of it: %#", async (run, words) => {
    await show(offer, running(run))
    expect(screen.getByText(words)).toBeVisible()
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull()
  })

  it("offers to search again once stopped, in words in the box", async () => {
    const value = running({ state: "stopped" })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search again" }))
    expect(value.draft).toHaveBeenCalledWith(
      "Search our sources for the owner again"
    )
  })

  it("reads Not searched once the thread holds Not now", async () => {
    await show(offer, cards({ outcome: () => ({ state: "declined" }) }))
    expect(screen.getByText(/^Not searched · The owner\./)).toBeVisible()
  })

  it("cannot be pressed while the Agent works", async () => {
    await show(offer, cards({ start: null, report: null }))
    expect(screen.getByRole("button", { name: "Search" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Not now" })).toBeDisabled()
  })
})

describe("what cite is given, and why", () => {
  it("lists the inputs as what cite will be given, folded, before Search", async () => {
    const { user } = await show(offer)
    expect(screen.queryByText("Looks for")).toBeNull()
    await openGiven(user)
    expect(screen.getByText("The owner")).toBeVisible()
    expect(
      screen.getByText(/The 1926 map does not show the line; the 1932 map does/)
    ).toBeVisible()
  })

  it("says each value ruled out and who ruled it out", async () => {
    const { user } = await show({
      ...offer,
      search: {
        ...offer.search!,
        ruled_out: [
          { attribute: "owner", value: "Guessed Gas Co.", by: "asked" },
          { attribute: "owner", value: "Turned Down Co.", by: "rejected" },
        ],
      },
    })
    await openGiven(user)
    expect(screen.getByText("Guessed Gas Co.")).toBeVisible()
    expect(screen.getByText("You ruled it out.")).toBeVisible()
    expect(screen.getByText("Turned Down Co.")).toBeVisible()
    expect(screen.getByText(/Rejected earlier/)).toBeVisible()
  })

  it("names the network: what cite is told the line carries", async () => {
    const { user } = await show(offer)
    await openGiven(user)
    expect(screen.getByText("Network")).toBeVisible()
    expect(screen.getByText("Natural gas pipelines")).toBeVisible()
    expect(screen.getByText("The network you are looking at.")).toBeVisible()
  })

  it("has no Network row for an offer saved before it said one", async () => {
    const { user } = await show({
      ...offer,
      search: { ...offer.search!, line_type: null },
    })
    await openGiven(user)
    expect(screen.queryByText("Network")).toBeNull()
  })

  it("has no Not row when nothing is ruled out", async () => {
    const { user } = await show({
      ...offer,
      search: { ...offer.search!, ruled_out: [] },
    })
    await openGiven(user)
    expect(screen.queryByText("Not")).toBeNull()
  })

  it.each<[boolean, RegExp]>([
    [true, /Along the traced line/],
    [false, /You named them/],
  ])(
    "says where the towns came from: from the line %s",
    async (from_line, words) => {
      const { user } = await show({
        ...offer,
        search: { ...offer.search!, from_line },
      })
      await openGiven(user)
      expect(screen.getByText(words)).toBeVisible()
    }
  )
})

describe("what cite did, once the search is over", () => {
  const steps: AgentStatement[] = [
    {
      kind: "search_step",
      text: "Our corpus of the journals: not searched, not available yet.",
      refs: [],
    },
    {
      kind: "search_step",
      text: "Searched the web, our sources only: 2 searches. Pages read: none.",
      refs: [],
      queries: ["Sampleton pipe line 1931", "Sampleton gas company"],
    },
  ]

  it("folds every step, and opens to each with the web's searches one a line", async () => {
    const { user } = await show(
      offer,
      running({ state: "done", statements: steps })
    )
    expect(
      screen.queryByText(/Our corpus of the journals: not searched/)
    ).toBeNull()
    const fold = screen.getByRole("button", { name: /^Searched the web/ })
    expect(fold).toHaveAttribute("aria-expanded", "false")
    await user.click(fold)
    expect(
      screen.getByText(/Our corpus of the journals: not searched/)
    ).toBeVisible()
    expect(screen.getByText("Sampleton pipe line 1931")).toBeVisible()
    expect(screen.getByText("Sampleton gas company")).toBeVisible()
    expect(screen.getByText("The owner")).toBeVisible()
    await user.click(fold)
    expect(
      screen.queryByText(/Our corpus of the journals: not searched/)
    ).toBeNull()
  })
})

describe("why a search reads its years", () => {
  it.each<[Parameters<typeof yearsNote>[0], number[], string | null]>([
    [null, [1931, 1932], null],
    [
      { kind: "maps", first: 1932, without: 1926, asked: [] },
      [1931, 1932],
      "The 1926 map does not show the line; the 1932 map does. These are the years just before it, when a line is most often reported.",
    ],
    [
      { kind: "asked", first: 1932, without: null, asked: [1931, 1932] },
      [1931, 1932],
      "The years you gave.",
    ],
    [
      { kind: "asked", first: 1932, without: null, asked: [1925, 1932] },
      [1931, 1932],
      "From the years you gave, those nearest the 1932 map: one search reads at most two.",
    ],
    [
      { kind: "open", first: 1929, without: null, asked: [] },
      [1928, 1929],
      "No earlier map to count back from, so the years nearest the 1929 map.",
    ],
  ])("%j reads its note", (basis, years, words) => {
    expect(yearsNote(basis, years)).toBe(words)
  })
})

describe("the years a search reads", () => {
  it.each<[number[], string]>([
    [[], "Nearest the first map that shows it"],
    [[1931, 1931], "1931"],
    [[1931, 1932], "1931 and 1932"],
    [[1930, 1933], "1930 to 1933"],
  ])("%j reads %s", (years, words) => {
    expect(yearsWords(years)).toBe(words)
  })
})

describe("a search card, at its edges", () => {
  it("names a section the network does not hold by its id's start", async () => {
    const elsewhere = {
      ...offer,
      search: {
        ...offer.search!,
        section_id: "abcdef12-0000-4000-8000-000000000000",
      },
    }
    const { user } = await show(elsewhere)
    await openGiven(user)
    expect(screen.getByText("abcdef12")).toBeVisible()
  })

  it("follows the search once Search was taken", async () => {
    const value = cards({ start: vi.fn(async () => true) })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search" }))
    expect(
      await screen.findByRole("button", { name: "Stop the search" })
    ).toBeVisible()
  })
})

describe("found in review", () => {
  it("goes back to Ready when the Search was not taken", async () => {
    const value = cards({ start: vi.fn(async () => false) })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search" }))
    expect(await screen.findByRole("button", { name: "Search" })).toBeVisible()
    expect(screen.queryByRole("button", { name: "Stop the search" })).toBeNull()
  })
})
