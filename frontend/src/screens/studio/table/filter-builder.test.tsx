import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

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

  it("offers every fact a section has, also one no section holds", async () => {
    const { user } = await openFilter()
    await user.click(screen.getByRole("button", { name: "Add filter" }))
    const facts = within(await screen.findByRole("list", { name: "Facts" }))
    expect(facts.getByRole("button", { name: /Pipeline/ })).toBeVisible()
    expect(facts.getByRole("button", { name: /Owner/ })).toBeVisible()
    // No section of the sample names an operator: offered all the same.
    expect(facts.getByRole("button", { name: /Operator/ })).toBeVisible()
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
