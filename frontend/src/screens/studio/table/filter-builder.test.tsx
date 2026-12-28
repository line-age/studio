import { GAS_WORDS } from "@/data/network-words"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import type { ViewSetting } from "@/data/agent/answer"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"
import { planFiltersIn } from "../view-change"

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function openFilter() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  const table = within(screen.getByRole("region", { name: "Table" }))
  await user.click(table.getByRole("button", { name: /^Filter/ }))
  return { user, table }
}

const names = (table: ReturnType<typeof within>) =>
  table
    .getAllByRole("button", { name: /^Go to .* on the map$/ })
    .map((button: HTMLElement) => button.textContent)

/** Opens Add filter (or another fact menu) and picks a fact. */
async function addFact(
  user: ReturnType<typeof userEvent.setup>,
  button: string,
  fact: string
) {
  await user.click(screen.getByRole("button", { name: button }))
  const facts = within(await screen.findByRole("list", { name: "Facts" }))
  await user.click(facts.getByRole("button", { name: new RegExp(fact) }))
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

// The whole screen renders for each: slow on a busy machine.
describe("the filter", { timeout: 30_000 }, () => {
  it("turns on Waiting for review, and the table lists the claims waiting", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter" }))
    await user.click(screen.getByRole("button", { name: "Waiting for review" }))
    expect(table.getByRole("heading", { name: "Claims waiting" })).toBeVisible()
    expect(useStudio.getState().needsDecisionOnly).toBe(true)
  })

  it("shows the left list's choice as the first row, and its cross brings back all sections", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    await user.click(screen.getByRole("button", { name: "Table" }))
    await user.click(
      screen.getByRole("button", { name: "North line, 2 sections" })
    )
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 1" }))
    const chosen = screen.getByRole("group", { name: "From the left list" })
    expect(within(chosen).getByText("North line")).toBeVisible()
    expect(screen.getByText("2 of 5 sections")).toBeVisible()

    await user.click(
      within(chosen).getByRole("button", {
        name: "Show all sections, not only North line",
      })
    )
    expect(screen.getByText("5 of 5 sections")).toBeVisible()
    expect(names(table)).toHaveLength(5)
  })

  it("applies a row only once a value is chosen, counting each value and Unknown last", async () => {
    const { user, table } = await openFilter()
    await addFact(user, "Add filter", "Owner")
    const row = screen.getByRole("group", { name: "Owner filter" })
    expect(within(row).getByText("Not applied yet")).toBeVisible()
    expect(names(table)).toHaveLength(5)

    await user.click(within(row).getByRole("button", { name: "Choose" }))
    const values = within(await screen.findByRole("list", { name: "owners" }))
    const items = values.getAllByRole("listitem")
    expect(items.map((li) => li.textContent)).toEqual([
      "Alder Gas Co.2",
      "Yew Fuel Co.2",
      "Unknown3",
    ])
    await user.click(values.getByRole("checkbox", { name: "Alder Gas Co." }))
    expect(names(table)).toEqual(["Alder to Birch", "Birch to Cedar"])
    expect(table.getByRole("button", { name: "Filter · 1" })).toBeVisible()
    expect(within(row).queryByText("Not applied yet")).toBeNull()
  })

  it("says why a range that cannot be true asks nothing, then applies it once fixed", async () => {
    const { user, table } = await openFilter()
    await addFact(user, "Add filter", "Diameter")
    const row = screen.getByRole("group", { name: "Diameter filter" })
    await user.type(
      within(row).getByRole("spinbutton", { name: "Diameter from" }),
      "10"
    )
    await user.type(
      within(row).getByRole("spinbutton", { name: "Diameter to" }),
      "4"
    )
    expect(within(row).getByText("From is after To")).toBeVisible()
    expect(names(table)).toHaveLength(5)

    await user.clear(
      within(row).getByRole("spinbutton", { name: "Diameter from" })
    )
    await user.type(
      within(row).getByRole("spinbutton", { name: "Diameter from" }),
      "1"
    )
    await user.clear(
      within(row).getByRole("spinbutton", { name: "Diameter to" })
    )
    await user.type(
      within(row).getByRole("spinbutton", { name: "Diameter to" }),
      "8"
    )
    expect(names(table)).toEqual(["Dale to Elm"])
  })

  it("shows a group the Agent made, any one row of it enough, and offers no way to make one", async () => {
    const { table } = await openFilter()
    expect(screen.queryByRole("button", { name: "Any of these" })).toBeNull()
    const either = (value: string) => ({
      fact: "pipeline",
      comparison: "is" as const,
      values: [value],
      low: null,
      high: null,
      inAnyGroup: true,
      from: "agent" as const,
    })
    act(() => useStudio.setState({ rows: [either("p-1"), either("p-2")] }))
    expect(screen.getByRole("group", { name: "Any of these" })).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Add to the group" })
    ).toBeNull()
    expect(names(table)).toEqual([
      "Alder to Birch",
      "Old route",
      "Birch to Cedar",
      "Dale to Elm",
    ])
  })

  it("offers the table's columns, in their order, and nothing else", async () => {
    const { user, table } = await openFilter()
    const heads = table
      .getAllByRole("columnheader")
      .map((head: HTMLElement) => head.textContent ?? "")
      .filter((text) => text !== "")
    await user.click(screen.getByRole("button", { name: "Add filter" }))
    const facts = within(await screen.findByRole("list", { name: "Facts" }))
      .getAllByRole("button")
      .map((fact) => fact.textContent ?? "")
    expect(facts).toHaveLength(heads.length)
    heads.forEach((head, i) => expect(head.startsWith(facts[i])).toBe(true))
    for (const gone of ["Length", "State", "Build date", "Traced by"])
      expect(facts.join()).not.toContain(gone)
  })

  it("finds sections by words in their name, and does not ask about Unknown", async () => {
    const { user, table } = await openFilter()
    await addFact(user, "Add filter", "Section")
    const row = screen.getByRole("group", { name: "Section filter" })
    await user.type(
      within(row).getByRole("textbox", { name: "Section contains" }),
      "birch"
    )
    expect(names(table)).toEqual(["Alder to Birch", "Birch to Cedar"])
    await user.click(within(row).getByRole("button", { name: "contains" }))
    expect(
      (await screen.findAllByRole("menuitem")).map((item) => item.textContent)
    ).toEqual(["contains"])
  })

  it("keeps a filter only a link or the Agent sets, named and in its unit", async () => {
    const { user } = await openFilter()
    act(() =>
      useStudio.getState().setRows([
        {
          fact: "length",
          comparison: "at-least",
          values: [],
          low: 1,
          high: null,
          inAnyGroup: false,
          from: "person",
        },
      ])
    )
    const row = await screen.findByRole("group", { name: "Length filter" })
    expect(within(row).getByText("km")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Add filter" }))
    const facts = within(await screen.findByRole("list", { name: "Facts" }))
    expect(facts.queryByRole("button", { name: /Length/ })).toBeNull()
  })

  it("asks the Agent with words in its box and sends nothing", async () => {
    const { user } = await openFilter()
    await user.click(screen.getByRole("button", { name: "Ask" }))
    expect(screen.getByDisplayValue("Filter the table to")).toBeVisible()
    expect(useStudio.getState().sentQuestions).toHaveLength(0)
  })

  it("marks a row the Agent made", async () => {
    const { table } = await openFilter()
    act(() =>
      useStudio.setState({
        rows: [
          {
            fact: "pipeline",
            comparison: "is",
            values: ["p-2"],
            low: null,
            high: null,
            inAnyGroup: false,
            from: "agent",
          },
        ],
      })
    )
    expect(screen.getByText("from the Agent")).toBeVisible()
    expect(names(table)).toEqual(["Old route", "Dale to Elm"])
  })
})

/*
 * A filter set outside the table's rows, as the chat sets one (planFilters)
 * or a link does: it is a line of the filter, counted in "Filter · n" on the
 * table and on the map bar, and its cross takes it off.
 */
describe("a filter the chat set", { timeout: 30_000 }, () => {
  /** Sets what the chat's plan for one setting sets, as the chat does. */
  const chatSets = (setting: ViewSetting) =>
    act(() =>
      useStudio.setState(
        planFiltersIn([setting], testNetwork().editions, GAS_WORDS).set
      )
    )
  const mapBar = () => within(screen.getByRole("group", { name: "Map bar" }))

  it("shows First shown as a line, counted on the table and the map bar, and its cross takes it off", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    chatSets({
      words: "first shown on the 1931 map",
      filter: "first_shown",
      low: 1931,
      high: 1931,
    })
    expect(mapBar().getByRole("button", { name: "Filter · 1" })).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 1" }))

    const line = screen.getByRole("group", {
      name: "First shown by the 1931 edition",
    })
    expect(within(line).getByText("Where")).toBeVisible()
    expect(screen.getByText("2 of 5 sections")).toBeVisible()

    await user.click(
      within(line).getByRole("button", {
        name: "Remove First shown by the 1931 edition",
      })
    )
    expect(screen.getByText("5 of 5 sections")).toBeVisible()
    expect(table.getByRole("button", { name: "Filter" })).toBeVisible()
    expect(mapBar().queryByRole("button", { name: /^Filter/ })).toBeNull()
  })

  it.each<[string, ViewSetting, string]>([
    ["state", { words: "in Ohio", filter: "state", value: "Ohio" }, "Ohio"],
    [
      "pipeline", // words: the setting's key
      { words: "in no pipeline", filter: "pipeline", value: "none" }, // words: the Agent's words
      "Unplaced",
    ],
    [
      "lacking",
      { words: "with no known owner", filter: "lacking", value: "owner" },
      "Unknown owner",
    ],
    [
      "proposal_waiting",
      { words: "with a proposal", filter: "proposal_waiting" },
      "Waiting for review",
    ],
    [
      "diameter", // words: the setting's key
      { words: "of 24 in", filter: "size", value: "24 in" },
      "Diameter",
    ],
    [
      "proposed_end",
      { words: "with a proposed end", filter: "proposed_end" },
      "Proposed end",
    ],
    ["length", { words: "longer than 1 km", filter: "length", low: 1 }, "km"],
    [
      "company",
      { words: "owned by Alder", filter: "company", value: "Alder Gas Co." },
      "Alder Gas Co.",
    ],
  ])("shows %s as a line, and counts it", async (_, setting, words) => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    chatSets(setting)
    expect(mapBar().getByRole("button", { name: "Filter · 1" })).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 1" }))
    const line = screen.getByRole("button", { name: /^Remove / })
    expect(line.getAttribute("aria-label")).toContain(words)
  })

  it("shows the switch on the lines in a group as a line, and its cross brings back all", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    act(() => useStudio.getState().setScope("pipelines"))
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 1" }))
    const line = screen.getByRole("group", { name: "In a pipeline" }) // words: the sample is gas
    expect(line).toHaveTextContent("Where")

    await user.click(within(line).getByRole("button", { name: /^Remove / }))

    expect(screen.getByText("5 of 5 sections")).toBeVisible()
  })

  it("names a tracer a link set by the id it carries when no section names them", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    act(() => useStudio.setState({ tracers: ["a-9"] }))
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 1" }))
    expect(screen.getByRole("button", { name: /^Remove .*a-9/ })).toBeVisible()
  })

  it("takes every one off with the filter's reset, the switch too", async () => {
    const user = userEvent.setup()
    await act(async () => {
      render(<StudioScreen />)
    })
    chatSets({ words: "in no pipeline", filter: "pipeline", value: "none" }) // words: the Agent's words
    chatSets({ words: "with a proposal", filter: "proposal_waiting" })
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 2" }))
    expect(
      within(screen.getByRole("group", { name: "Unplaced" })).getByText("Where")
    ).toBeVisible()
    expect(
      within(
        screen.getByRole("group", { name: "Waiting for review" })
      ).getByText("And")
    ).toBeVisible()

    await user.click(screen.getByRole("button", { name: "Reset" }))

    expect(screen.getByText("5 of 5 sections")).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull()
  })
})
