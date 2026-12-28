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
    const at = table
      .getAllByRole("columnheader")
      .findIndex((head: HTMLElement) => /Last seen/.test(head.textContent))
    const lastSeenShown = () =>
      table
        .getAllByRole("row")
        .slice(1, -1)
        .map((row: HTMLElement) => row.children[at]?.textContent ?? "")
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

  it("sums up each column under it: the count once, Unknown, the years", async () => {
    const { table } = await openTable()
    const heads = table
      .getAllByRole("columnheader")
      .map((head: HTMLElement) => head.textContent)
    const cells = within(table.getAllByRole("row").at(-1) ?? document.body)
      .getAllByRole("cell")
      // What shows, without what a click on an Unknown count says to a screen reader.
      .map((cell: HTMLElement) =>
        (cell.textContent ?? "").replace(/, show only .*$/, "")
      )
    const under = (name: string) =>
      cells[heads.findIndex((head: string) => head.includes(name))]
    expect(under("Section")).toBe("5 sections")
    expect(under("Pipeline")).toBe("1 in no pipeline")
    expect(under("Owner")).toBe("3 Unknown")
    expect(under("Diameter")).toBe("3 Unknown")
    expect(under("Status")).toBe("1 Unknown")
    expect(under("First seen")).toBe("1931 to 1937")
    expect(cells.some((cell: string) => cell.startsWith("Sum:"))).toBe(false)
  })

  it("has no column for what Studio works out itself or for a section's code", async () => {
    const { table } = await openTable()
    for (const name of ["Code", "Build date", "Length", "State", "Traced by"])
      expect(
        table.queryByRole("columnheader", { name: new RegExp(`^${name}`) })
      ).toBeNull()
  })

  it("puts the columns that are not attributes first, each saying where it is from", async () => {
    const { table } = await openTable()
    const heads = table
      .getAllByRole("columnheader")
      .slice(1)
      .map(
        (head: HTMLElement) =>
          within(head).getAllByRole("button")[0] as HTMLElement
      )
    const described = heads.map((head: HTMLElement) =>
      head.getAttribute("aria-description")
    )
    const marked = described.map((words: string | null) => words !== null)
    expect(marked).toEqual([false, true, true, true, false, false, false])
    expect(described[1]).toContain("(feature)")
    expect(described[2]).toContain("section's pipeline (feature_link)")
    expect(described[3]).toContain("(source)")
  })

  it("shows a column only once a section of the network has its value, and offers the rest in Columns", async () => {
    const { user, table } = await openTable()
    expect(table.queryByRole("columnheader", { name: /^Operator/ })).toBeNull()
    expect(table.getByRole("columnheader", { name: /^Owner/ })).toBeVisible()

    await user.click(table.getByRole("button", { name: "Columns" }))
    const notHeld = within(
      await screen.findByRole("group", { name: "No section has one yet" })
    )
    const operator = notHeld.getByRole("menuitemcheckbox", { name: "Operator" })
    expect(operator).not.toBeChecked()
    expect(
      within(screen.getByRole("group", { name: "In this network" })).getByRole(
        "menuitemcheckbox",
        { name: "Owner" }
      )
    ).toBeChecked()
    await user.click(operator)
    expect(table.getByRole("columnheader", { name: /^Operator/ })).toBeVisible()
  })

  it("shows a column while its only value is a proposal waiting", async () => {
    const network = testNetwork()
    load.network = {
      ...network,
      sections: network.sections.map((s, i) => ({
        ...s,
        values: s.values.map((v) =>
          v.attribute === "Operator" && i === 0 ? { ...v, proposals: 1 } : v
        ),
      })),
    }
    const { table } = await openTable()
    expect(table.getByRole("columnheader", { name: /^Operator/ })).toBeVisible()
  })

  it("lists the sections in their own order when the address sorts by a fact with no column", async () => {
    const { table } = await openTable()
    const unsorted = names(table)
    act(() => useStudio.getState().setSort({ fact: "length", desc: true }))
    expect(names(table)).toEqual(unsorted)
  })

  it("shows the Pipeline column while sections are only proposed for one", async () => {
    const network = testNetwork()
    const proposed = network.sections.map((s) => ({
      ...s,
      pipelineId: null,
      proposedMemberships: [],
    }))
    const waiting = network.sections.flatMap((s) => s.proposedMemberships)
    expect(waiting.length).toBeGreaterThan(0)
    load.network = {
      ...network,
      sections: proposed.map((s, i) =>
        i === 0 ? { ...s, proposedMemberships: waiting.slice(0, 1) } : s
      ),
    }
    const { table } = await openTable()
    expect(table.getByRole("columnheader", { name: /^Pipeline/ })).toBeVisible()
  })

  it("says the day a section was added under Created", async () => {
    const network = testNetwork()
    load.network = {
      ...network,
      sections: network.sections.map((s, i) =>
        i === 0 ? { ...s, addedAt: "2026-11-12" } : s
      ),
    }
    const { table } = await openTable()
    expect(table.getByRole("columnheader", { name: /^Created/ })).toBeVisible()
    expect(table.getByText("12 Nov 2026")).toBeVisible()
    expect(
      table.queryByRole("button", { name: /whose Created is Unknown/ })
    ).toBeNull()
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
      JSON.stringify({ owner: 90, nonsense: "wide" })
    )
    const { table } = await openTable()
    expect(
      table.getByRole("separator", { name: "Owner column width" })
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

describe("editing the ticked sections", { timeout: 30_000 }, () => {
  const details = () =>
    within(screen.getByRole("tabpanel", { name: "Details" }))

  it("ticks every section the filter leaves from the head, and none again", async () => {
    const { user, table } = await openTable()
    await user.click(
      screen.getByRole("button", { name: "North line, 2 sections" })
    )
    const all = table.getByRole("checkbox", {
      name: "All 2 sections in the table",
    })
    await user.click(all)
    expect(table.getByText("2 selected")).toBeVisible()
    expect(all).toBeChecked()
    await user.click(
      table.getByRole("checkbox", { name: "Select Alder to Birch" })
    )
    expect(all).toBePartiallyChecked()
    await user.click(all)
    await user.click(all)
    expect(useStudio.getState().selection.size).toBe(0)
    expect(table.getByText("2 of 5")).toBeVisible()
  })

  it("opens the right panel on the first tick, follows the ticks, and Clear selects nothing", async () => {
    const { user, table } = await openTable()
    const tick = (name: string) =>
      user.click(table.getByRole("checkbox", { name: `Select ${name}` }))
    await tick("Alder to Birch")
    expect(
      details().getByRole("heading", { name: "Alder to Birch" })
    ).toBeVisible()
    await tick("Birch to Cedar")
    expect(details().getByText("2 sections")).toBeVisible()
    await user.click(table.getByRole("button", { name: "Clear" }))
    expect(table.getByText("5 of 5")).toBeVisible()
  })

  it("leaves the right panel shut once a person closes it", async () => {
    const { user, table } = await openTable()
    const tick = (name: string) =>
      user.click(table.getByRole("checkbox", { name: `Select ${name}` }))
    await tick("Alder to Birch")
    await user.click(screen.getByRole("button", { name: "Details" }))
    await tick("Birch to Cedar")
    await tick("Birch to Cedar")
    expect(screen.queryByRole("tabpanel", { name: "Details" })).toBeNull()
  })

  it("says what each value becomes, and leaves a section that says it already", async () => {
    const network = testNetwork()
    const set = (id: string, value: string | null) => {
      const values = network.sections.find((s) => s.id === id)?.values ?? []
      const row = values.find((v) => v.attribute === "Diameter")
      if (row) row.value = value
      else values.push({ attribute: "Diameter", value, proposals: 0 })
    }
    set("s-1", "8 in")
    set("s-2", "20 in")
    set("s-3", null)
    load.network = network
    const { user, table } = await openTable()
    for (const id of ["s-1", "s-2", "s-3"]) {
      const name = network.sections.find((s) => s.id === id)?.name
      await user.click(table.getByRole("checkbox", { name: `Select ${name}` }))
    }
    await user.click(details().getByRole("button", { name: /^Diameter:/ }))
    await user.type(
      details().getByRole("spinbutton", { name: "Diameter" }),
      "20"
    )
    const lines = within(details().getByRole("list", { name: "What changes" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent)
    expect(lines).toEqual([
      "Unknown→becomes20 in1 section",
      "8 in→becomes20 in1 section",
    ])
    expect(
      details().getByRole("button", { name: "Save on 2 sections" })
    ).toBeEnabled()
  })
})
