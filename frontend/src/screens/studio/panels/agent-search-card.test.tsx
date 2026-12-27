import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { agentAnswer, type AgentStatement } from "@/data/agent/answer"
import { PAGES, QUERIES } from "@/test/citation-examples"
import { renderInStudio } from "@/test/in-studio"

import { AgentCards, type AgentCardsValue, type SearchRun } from "./agent-cards"
import { yearsNote, yearsWords } from "./agent-search-card"
import { AgentStatementView } from "./agent-statement"

/*
 * A search offered before it runs, as the citation search card (Figma
 * `132:433`, plan 003 C5), from the service's own invented example. Only
 * Search starts it; Not now and Change towns spend nothing; while it runs
 * the card shows cite's lines and Stop; once over it says what was searched.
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

/** The card, by its title: "Find a source: Owner", "Finding a source: ...". */
const card = (title: RegExp = /a source: Owner$|: Owner$/) =>
  within(screen.getByRole("region", { name: title }))

describe("a search card", () => {
  it("names every fact it searches for", async () => {
    await show({
      ...offer,
      search: { ...offer.search!, attributes: ["owner", "diameter"] },
    })
    const it = card(/^Find a source: Owner, Diameter$/)
    expect(it.getByText(/Owner, Diameter are/)).toBeVisible()
  })

  it("reads out the search, and starts it only on Search", async () => {
    const { user, value } = await show(offer)
    const it = card(/^Find a source: Owner$/)
    expect(it.getByText("Waits for you")).toBeVisible()
    // Where it looks and the most it may read, before the press.
    expect(it.getByText("Our journals")).toBeVisible()
    expect(it.getByText("Paid")).toBeVisible()
    expect(it.getByText(/^Reads up to 6 of the pages/)).toBeVisible()
    expect(it.queryByText(/web/i)).toBeNull()
    expect(it.queryByRole("switch")).toBeNull()
    expect(value.start).not.toHaveBeenCalled()
    await user.click(it.getByRole("button", { name: "Search" }))
    expect(value.start).toHaveBeenCalledWith(offer.search!.id)
    // At once, the card follows the search it started.
    expect(
      card(/^Finding a source: Owner$/).getByRole("button", { name: "Stop" })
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
    await show({
      ...offer,
      search: { ...offer.search!, ready: false, places: [] },
    })
    expect(screen.getByRole("button", { name: "Search" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Change towns" })).toBeNull()
    expect(screen.getByText(/Say a town it runs through/)).toBeVisible()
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
    const it = card(/^Finding a source: Owner$/)
    expect(it.getByText("Reading page 14 of 23")).toBeVisible()
    expect(it.queryByRole("button", { name: "Search" })).toBeNull()
    await user.click(it.getByRole("button", { name: "Stop" }))
    expect(value.stop).toHaveBeenCalled()
  })

  it("shows what our journals matched once they answered", async () => {
    const steps = ["Reading page 14 of 23"]
    const journals = { passages: 463, listed: 10, pages: [] }
    await show(offer, running({ state: "searching", steps, journals }))
    const it = card(/^Finding a source: Owner$/)
    expect(it.getByText("463 passages · 10 pages listed")).toBeVisible()
    expect(it.getByText("Reading page 14 of 23")).toBeVisible()
  })

  it("says it is starting before cite sends a step", async () => {
    await show(offer, running({ state: "searching", steps: [] }))
    expect(
      card(/^Finding a source: Owner$/).getByText("Starting the search")
    ).toBeVisible()
  })

  it.each<[SearchRun, RegExp, string]>([
    [
      { state: "done", statements: [] },
      /^No source found: Owner$/,
      "Nothing found for these years and towns.",
    ],
    [
      {
        state: "done",
        statements: [
          { kind: "finding", text: "", refs: [] },
          { kind: "finding", text: "", refs: [] },
        ],
      },
      /^Found a source: Owner$/,
      "2 passages found, below.",
    ],
    [
      {
        state: "done",
        statements: [{ kind: "finding", text: "", refs: [] }],
      },
      /^Found a source: Owner$/,
      "1 passage found, below.",
    ],
    [
      { state: "stopped" },
      /^Search stopped: Owner$/,
      "Stopped. Nothing was found and nothing was written.",
    ],
    [
      { state: "refused", text: "A search is already running." },
      /^Search failed: Owner$/,
      "Not run. A search is already running.",
    ],
    [
      { state: "failed", text: "Our journals could not be reached." },
      /^Search failed: Owner$/,
      "Our journals could not be reached.",
    ],
    [
      {
        state: "stopped",
        journals: { passages: 1, listed: 1, pages: [] },
      },
      /^Search stopped: Owner$/,
      "1 passage · 1 page listed",
    ],
  ])("closes with what came of it: %#", async (run, title, words) => {
    await show(offer, running(run))
    expect(card(title).getByText(words)).toBeVisible()
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull()
  })

  it("offers ways on when nothing was found, each a request in words", async () => {
    const value = running({ state: "done", statements: [] })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Widen the years" }))
    expect(value.draft).toHaveBeenCalledWith(
      "Search our sources for the owner, over more years"
    )
    await user.click(screen.getByRole("button", { name: "Change towns" }))
    expect(value.draft).toHaveBeenCalledWith("Search by Sampleton")
  })

  it("offers only the ways on that can work: no towns to change, no fact to set", async () => {
    await show(
      {
        ...offer,
        search: {
          ...offer.search!,
          places: [],
          section_id: "abcdef12-0000-4000-8000-000000000000",
        },
      },
      running({ state: "done", statements: [] })
    )
    expect(
      screen.getByRole("button", { name: "Widen the years" })
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Change towns" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Set it by hand" })).toBeNull()
  })

  it("offers to search again once it found something, in words in the box", async () => {
    const value = running({
      state: "done",
      statements: [{ kind: "finding", text: "", refs: [] }],
    })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search again" }))
    expect(value.draft).toHaveBeenCalledWith(
      "Search our sources for the owner again"
    )
  })

  it("offers to search again once stopped, in words in the box", async () => {
    const value = running({ state: "stopped" })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search again" }))
    expect(value.draft).toHaveBeenCalledWith(
      "Search our sources for the owner again"
    )
  })

  it("tries again after a failure only in words in the box", async () => {
    const value = running({ state: "failed", text: "Could not be reached." })
    const { user } = await show(offer, value)
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Try again" }))
    expect(value.draft).toHaveBeenCalledWith(
      "Search our sources for the owner again"
    )
    expect(value.start).not.toHaveBeenCalled()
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
  it("lists what cite will be given before Search, each with where it came from", async () => {
    await show(offer)
    const it = card(/^Find a source: Owner$/)
    expect(it.getByText("Given")).toBeVisible()
    expect(it.getByText(yearsWords(offer.search!.years))).toBeVisible()
    expect(
      it.getByText(/The 1926 map does not show the line; the 1932 map does/)
    ).toBeVisible()
  })

  it("says each value ruled out and who ruled it out", async () => {
    await show({
      ...offer,
      search: {
        ...offer.search!,
        ruled_out: [
          { attribute: "owner", value: "Guessed Gas Co.", by: "asked" },
          { attribute: "owner", value: "Turned Down Co.", by: "rejected" },
        ],
      },
    })
    expect(screen.getByText("Guessed Gas Co.")).toBeVisible()
    expect(screen.getByText("You ruled it out.")).toBeVisible()
    expect(screen.getByText("Turned Down Co.")).toBeVisible()
    expect(screen.getByText(/Rejected earlier/)).toBeVisible()
  })

  it("names the network: what cite is told the line carries", async () => {
    await show(offer)
    expect(screen.getByText("Network")).toBeVisible()
    expect(screen.getByText("Natural gas pipelines")).toBeVisible()
    expect(screen.getByText("The network you are looking at.")).toBeVisible()
  })

  it("has no Network row for an offer saved before it said one", async () => {
    await show({
      ...offer,
      search: { ...offer.search!, line_type: null },
    })
    expect(screen.queryByText("Network")).toBeNull()
  })

  it("has no Not row when nothing is ruled out", async () => {
    await show({
      ...offer,
      search: { ...offer.search!, ruled_out: [] },
    })
    expect(screen.queryByText("Not")).toBeNull()
  })

  it.each<[boolean, RegExp]>([
    [true, /Along the traced line/],
    [false, /You named them/],
  ])(
    "says where the towns came from: from the line %s",
    async (from_line, words) => {
      await show({
        ...offer,
        search: { ...offer.search!, from_line },
      })
      expect(screen.getByText(words)).toBeVisible()
    }
  )
})

describe("the pages of our journals a search listed", () => {
  const LINE = "2 pages listed mention its name, but none gave the owner."
  const step: AgentStatement = {
    kind: "search_step",
    text: LINE,
    refs: [],
    journals: { passages: 81, listed: 2, opened: 1, pages: PAGES },
  }

  it("counts them, and shows each with its words and a link to that page", async () => {
    const found: AgentStatement = { kind: "finding", text: "", refs: [] }
    const { user } = await show(
      offer,
      running({ state: "done", statements: [found, step] })
    )
    const it = card(/^Found a source: Owner$/)
    expect(
      it.getByText("81 passages · 2 pages listed · 1 opened")
    ).toBeVisible()
    expect(it.queryByRole("listitem")).toBeNull()
    await user.click(it.getByRole("button", { name: "Show the 2 pages" }))
    const [first, second] = it.getAllByRole("listitem")
    expect(within(first).getByText("Opened")).toBeVisible()
    expect(within(first).getByText("Pell Creek").tagName).toBe("STRONG")
    const link = within(first).getByRole("link", {
      name: /^Open Example Gas Journal .*, p\. 41/,
    })
    expect(link).toHaveAttribute("href", PAGES[0].url)
    expect(link).toHaveAttribute("target", "_blank")
    expect(within(second).queryByText("Opened")).toBeNull()
    expect(within(second).queryByText(/p\. /)).toBeNull()
    await user.click(within(first).getByRole("button", { name: /^2 more/ }))
    expect(within(first).getByText(/pipe is strung west of/)).toBeVisible()
  })

  it("says in the Agent's words what was not found, with the pages and the ways on", async () => {
    await show(offer, running({ state: "done", statements: [step] }))
    const it = card(/^No source found: Owner$/)
    expect(it.getByText(LINE)).toBeVisible()
    expect(it.getByRole("button", { name: "Show the 2 pages" })).toBeVisible()
    expect(it.getByRole("button", { name: "Widen the years" })).toBeVisible()
  })

  it("lists every question the search put to our journals, and says when the leads were weak", async () => {
    const journals = {
      ...step.journals!,
      strength: "weak" as const,
      queries: QUERIES,
    }
    await show(
      offer,
      running({ state: "done", statements: [{ ...step, journals }] })
    )
    const it = card(/^No source found: Owner$/)
    expect(
      it.getByText("81 passages · 2 pages listed · 1 opened · weak leads")
    ).toBeVisible()
    expect(it.getByText("Asked our journals")).toBeVisible()
    expect(it.getByText("Pell Creek with Orrin, in one passage")).toBeVisible()
    expect(
      it.getByText("Harlow Gas Company with Pell Creek, 1947 to 1950")
    ).toBeVisible()
  })

  it("has no list of questions for a search saved before they were kept", async () => {
    await show(offer, running({ state: "done", statements: [step] }))
    expect(screen.queryByText("Asked our journals")).toBeNull()
  })

  it("has no list when no page mentions it", async () => {
    const none = { passages: 0, listed: 0, opened: 0, pages: [] }
    const text = "No page in our journals mentions its name."
    await show(
      offer,
      running({
        state: "done",
        statements: [{ ...step, text, journals: none }],
      })
    )
    expect(screen.getByText(text)).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull()
  })
})

describe("what cite did in a search saved when it read the web", () => {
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

  it("lists its latest steps, the web's searches one a line, and Show all for the rest", async () => {
    const { user } = await show(
      offer,
      running({ state: "done", statements: steps })
    )
    const it = card(/^No source found: Owner$/)
    expect(it.getByText("Sampleton pipe line 1931")).toBeVisible()
    expect(it.getByText("Sampleton gas company")).toBeVisible()
    expect(
      it.queryByText(/Our corpus of the journals: not searched/)
    ).toBeNull()
    await user.click(it.getByRole("button", { name: "Show all 4 steps" }))
    expect(
      it.getByText(/Our corpus of the journals: not searched/)
    ).toBeVisible()
  })
})

describe("why a search reads its years", () => {
  it.each<[Parameters<typeof yearsNote>[0], string | null]>([
    [null, null],
    [
      { kind: "maps", first: 1932, without: 1926, asked: [] },
      "The 1926 map does not show the line; the 1932 map does.",
    ],
    [
      { kind: "asked", first: 1932, without: null, asked: [1925, 1932] },
      "The years you gave.",
    ],
    [
      { kind: "open", first: 1929, without: null, asked: [] },
      "The 1929 map shows the line, and there is no earlier map to count back from.",
    ],
  ])("%j reads its note", (basis, words) => {
    expect(yearsNote(basis)).toBe(words)
  })
})

describe("the years a search reads", () => {
  it.each<[number[], string]>([
    [[], "The five years up to the first map that shows it"],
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
    await show(elsewhere)
    expect(screen.getAllByText(/abcdef12/).length).toBeGreaterThan(0)
  })

  it("follows the search once Search was taken", async () => {
    const value = cards({ start: vi.fn(async () => true) })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search" }))
    expect(await screen.findByRole("button", { name: "Stop" })).toBeVisible()
  })
})

describe("found in review", () => {
  it("goes back to Ready when the Search was not taken", async () => {
    const value = cards({ start: vi.fn(async () => false) })
    const { user } = await show(offer, value)
    await user.click(screen.getByRole("button", { name: "Search" }))
    expect(await screen.findByRole("button", { name: "Search" })).toBeVisible()
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull()
  })
})
