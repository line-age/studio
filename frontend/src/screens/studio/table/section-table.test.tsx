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

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  return { user, table: within(screen.getByRole("region", { name: "Table" })) }
}

/** The names of the sections listed, in order. */
const names = (table: ReturnType<typeof within>) =>
  table
    .getAllByRole("button", { name: /^Go to .* on the map$/ })
    .map((button: HTMLElement) => button.textContent)

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

// The whole screen renders for each: slow on a busy machine.
describe("the table", { timeout: 30_000 }, () => {
  it("lists every section of the network with real rows when opened", async () => {
    const { table } = await openTable()
    expect(table.getByText("5 of 5")).toBeVisible()
    // In the network's own order: by the edition that first shows each.
    expect(names(table)).toEqual([
      "Alder to Birch",
      "Old route",
      "Birch to Cedar",
      "Dale to Elm",
      "Unnamed section",
    ])
    expect(table.getByRole("columnheader", { name: /Pipeline/ })).toBeVisible()
    // Unknown is the word, never a blank.
    expect(table.getAllByText("Unknown").length).toBeGreaterThan(0)
  })

  it("on a pipeline drops the Pipeline column and names the choice in a chip", async () => {
    const { user, table } = await openTable()
    await user.click(
      screen.getByRole("button", { name: "North line, 2 sections" })
    )
    expect(table.getByText("2 of 5")).toBeVisible()
    expect(table.getByText("Pipeline is North line")).toBeVisible()
    expect(table.queryByRole("columnheader", { name: /Pipeline/ })).toBeNull()
    expect(names(table)).toEqual(["Alder to Birch", "Birch to Cedar"])
    expect(table.getByRole("button", { name: "Filter · 1" })).toBeVisible()

    await user.click(
      table.getByRole("button", {
        name: "Show all sections, not only Pipeline is North line",
      })
    )
    expect(table.getByText("5 of 5")).toBeVisible()
  })

  it("sorts Z to A on Diameter by inches, with Unknown last", async () => {
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Diameter" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Sort Z to A" })
    )
    expect(names(table).slice(0, 2)).toEqual(["Alder to Birch", "Dale to Elm"])
    expect(
      table.getByRole("columnheader", { name: /Diameter/ })
    ).toHaveAttribute("aria-sort", "descending")
    expect(window.location.search).toContain("o=-size")
  })

  it("narrows by code as the search is typed, and counts it as a filter", async () => {
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Search" }))
    await user.type(table.getByRole("searchbox"), "0003")
    expect(names(table)).toEqual(["Dale to Elm"])
    expect(table.getByText("1 of 5")).toBeVisible()
    expect(table.getByRole("button", { name: "Filter · 1" })).toBeVisible()

    await user.keyboard("{Escape}")
    expect(names(table)).toHaveLength(5)
  })

  it("says what is left out when nothing passes, and Clear filters brings it back", async () => {
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Search" }))
    await user.type(table.getByRole("searchbox"), "no such line")
    expect(table.getByText("No section passes these filters")).toBeVisible()
    expect(
      table.getByText(
        "5 sections are left out by 1 filter. The selection is unchanged."
      )
    ).toBeVisible()
    await user.click(table.getByRole("button", { name: "Clear filters" }))
    expect(names(table)).toHaveLength(5)
  })

  it("selects one section from its name, shows it in Details and marks its row", async () => {
    const { user, table } = await openTable()
    act(() => useStudio.getState().select(["s-1", "s-3"]))
    await user.click(
      table.getByRole("button", { name: "Go to Dale to Elm on the map" })
    )
    expect([...useStudio.getState().selection]).toEqual(["s-3"])
    expect(useStudio.getState().clicked).toEqual({
      kind: "section",
      id: "s-3",
    })
    expect(
      table
        .getByRole("button", { name: "Go to Dale to Elm on the map" })
        .closest("tr")
    ).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("button", { name: "Details" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  })

  it("hides a column from its menu, and the Columns menu shows it unticked", async () => {
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Owner" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Hide column" })
    )
    expect(table.queryByRole("columnheader", { name: /Owner/ })).toBeNull()

    await user.click(table.getByRole("button", { name: "Columns" }))
    expect(
      screen.getByRole("menuitemcheckbox", { name: "Owner" })
    ).not.toBeChecked()
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Owner" }))
    expect(table.getByRole("columnheader", { name: /Owner/ })).toBeVisible()
  })
})
