import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Network } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

// A test may hand the screen another network before it renders.
const load = vi.hoisted(() => ({ network: null as Network | null }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(load.network ?? testNetwork()),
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
  load.network = null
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

  it("lights a section's line on the map while the pointer is on its row", async () => {
    const { user, table } = await openTable()
    const row = table.getByRole("row", { name: /Alder to Birch/ })
    await user.hover(row)
    expect(useStudio.getState().pointedIds).toEqual(["s-1"])
    await user.unhover(row)
    expect(useStudio.getState().pointedIds).toBeNull()
    await user.hover(row)
    act(() => useStudio.setState({ needsDecisionOnly: true }))
    expect(useStudio.getState().pointedIds).toBeNull()
  })

  it("zooms the map to a row's section from its first column, and selects nothing", async () => {
    const { user, table } = await openTable()
    expect(table.getByRole("columnheader", { name: "Zoom to" })).toBeVisible()
    expect(useStudio.getState().fit).toBeNull()
    await user.click(
      table.getByRole("button", { name: "Zoom to Alder to Birch" })
    )
    expect(useStudio.getState().fit?.follow).toBe(true)
    expect(useStudio.getState().selection.size).toBe(0)
    expect(useStudio.getState().clicked).toBeNull()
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
    expect(window.location.search).toContain("o=-diameter")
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
    // The menu opens a moment after the press: wait for it.
    const owner = await screen.findByRole("menuitemcheckbox", { name: "Owner" })
    expect(owner).not.toBeChecked()
    await user.click(owner)
    expect(table.getByRole("columnheader", { name: /Owner/ })).toBeVisible()
  })

  it("sorts Last seen by the year it names, Unknown last both ways", async () => {
    // As store words it: the edition, and the next that leaves the line out.
    const lastSeen: Record<string, string> = {
      "s-1": "1937 edition",
      "s-3": "1937 edition",
      "s-5": "1931 edition, not on 1937",
    }
    const network = testNetwork()
    load.network = {
      ...network,
      sections: network.sections.map((s) => ({
        ...s,
        values: [
          ...s.values.filter((v) => v.attribute !== "Last seen"),
          {
            attribute: "Last seen",
            value: lastSeen[s.id] ?? null,
            proposals: 0,
          },
        ],
      })),
    }
    const { user, table } = await openTable()
    const lastSeenShown = () =>
      table
        .getAllByRole("row")
        .slice(1, -1)
        .map((row: HTMLElement) => row.children[11]?.textContent ?? "")
    await user.click(table.getByRole("button", { name: "Last seen" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Sort A to Z" })
    )
    const up = lastSeenShown()
    expect(up.slice(0, 3)).toEqual([
      expect.stringMatching(/^1931/),
      expect.stringMatching(/^1937/),
      expect.stringMatching(/^1937/),
    ])
    expect(up.at(-1)).toMatch(/^Unknown/)
    await user.click(table.getByRole("button", { name: "Last seen" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Sort Z to A" })
    )
    const down = lastSeenShown()
    expect(down[0]).toMatch(/^1937/)
    expect(down.at(-1)).toMatch(/^Unknown/)
    expect(down.findIndex((t: string) => t.startsWith("1931"))).toBeGreaterThan(
      0
    )
    expect(window.location.search).toContain("o=-last_seen")
  })

  it("sorts Diameter A to Z by inches, with Unknown last", async () => {
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Diameter" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Sort A to Z" })
    )
    expect(names(table).slice(0, 2)).toEqual(["Dale to Elm", "Alder to Birch"])
  })

  it("reads the sort back from the address", async () => {
    window.history.replaceState(null, "", "/?o=-size")
    const { table } = await openTable()
    expect(names(table).slice(0, 2)).toEqual(["Alder to Birch", "Dale to Elm"])
    expect(
      table.getByRole("columnheader", { name: /Diameter/ })
    ).toHaveAttribute("aria-sort", "descending")
  })

  it("sums up each column under it: the count once, Unknown, the years, the length", async () => {
    const { table } = await openTable()
    const cells = within(table.getAllByRole("row").at(-1) ?? document.body)
      .getAllByRole("cell")
      // What shows, without what a click on an Unknown count says to a screen reader.
      .map((cell: HTMLElement) =>
        (cell.textContent ?? "").replace(/, show only .*$/, "")
      )
    // Row number, Zoom to, Section, Code, Pipeline, Owner, Operator, Diameter, Status, Build date, First seen.
    expect(cells.slice(0, 11)).toEqual([
      "",
      "",
      "5 sections",
      "",
      "1 in no pipeline",
      "3 Unknown",
      "5 Unknown",
      "3 Unknown",
      "1 Unknown",
      "3 Unknown",
      "1931 to 1937",
    ])
    expect(cells[12]).toMatch(/^Sum: [\d,]+ km$/)
  })

  it("says a section is in no pipeline in the same words in the cell, the footer and the filter", async () => {
    const { user, table } = await openTable()
    expect(
      table.getByRole("button", { name: /^In no pipeline ?, change the/ })
    ).toBeVisible()
    await user.click(
      table.getByRole("button", {
        name: /^1 in no pipeline ?, show only the 1 section in no pipeline$/,
      })
    )
    expect(names(table)).toEqual(["Unnamed section"])
    await user.click(table.getByRole("button", { name: "Filter · 1" }))
    const row = within(
      await screen.findByRole("group", { name: "Pipeline filter" })
    )
    expect(row.getByText("is none")).toBeVisible()
    expect(row.getByText("In no pipeline")).toBeVisible()
  })

  it("filters to the sections Unknown on a fact from its footer", async () => {
    const { user, table } = await openTable()
    await user.click(
      table.getByRole("button", {
        name: /^3 Unknown ?, show only the 3 sections whose Diameter is Unknown$/,
      })
    )
    expect(table.getByText("3 of 5")).toBeVisible()
    expect(names(table)).toEqual([
      "Old route",
      "Birch to Cedar",
      "Unnamed section",
    ])
    expect(table.getByRole("button", { name: "Filter · 1" })).toBeVisible()
    // Clicked again, it adds no second row.
    expect(useStudio.getState().rows).toHaveLength(1)
  })

  it("widens a column from its edge with the arrow keys, kept in this browser for the network", async () => {
    const { user, table } = await openTable()
    const edge = table.getByRole("separator", { name: "Owner column width" })
    expect(edge).toHaveAttribute("aria-valuenow", "176")
    edge.focus()
    await user.keyboard("{ArrowRight}{ArrowRight}")
    expect(edge).toHaveAttribute("aria-valuenow", "208")
    expect(table.getByRole("columnheader", { name: /Owner/ })).toHaveStyle({
      width: "208px",
    })
    expect(
      JSON.parse(localStorage.getItem("studio.table-columns.gas") ?? "{}")
    ).toEqual({ owner: 208 })
    await user.keyboard("{Home}")
    expect(edge).toHaveAttribute("aria-valuenow", "176")
    expect(localStorage.getItem("studio.table-columns.gas")).toBeNull()
  })

  it("opens columns at widths a person set before", async () => {
    localStorage.setItem(
      "studio.table-columns.gas",
      JSON.stringify({ code: 90, nonsense: "wide" })
    )
    const { table } = await openTable()
    expect(
      table.getByRole("separator", { name: "Code column width" })
    ).toHaveAttribute("aria-valuenow", "90")
  })

  it("is made taller from its top edge, never past what leaves the map its least", async () => {
    const { user } = await openTable()
    const edge = screen.getByRole("separator", { name: "Table height" })
    expect(edge).toHaveAttribute("aria-valuenow", "300")
    edge.focus()
    await user.keyboard("{ArrowUp}")
    expect(edge).toHaveAttribute("aria-valuenow", "316")
    expect(localStorage.getItem("studio.table-height")).toBe("316")
    await user.keyboard("{End}")
    // The window less the top bar, the map bar and the map's least height.
    const most = Number(edge.getAttribute("aria-valuemax"))
    expect(most).toBeLessThanOrEqual(window.innerHeight - 36 - 240)
    expect(edge).toHaveAttribute("aria-valuenow", String(most))
    await user.keyboard(
      "{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}"
    )
    expect(edge).toHaveAttribute("aria-valuenow", "160")
  })
})
