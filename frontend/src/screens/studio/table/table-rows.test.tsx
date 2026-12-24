import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Network } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

const SECTIONS = 500

function longNetwork(): Network {
  const network = testNetwork()
  const sections = Array.from({ length: SECTIONS }, (_, i) => {
    const s = network.sections[i % network.sections.length]
    const k = Math.floor(i / network.sections.length)
    return k === 0
      ? s
      : {
          ...s,
          id: `${s.id}-${k}`,
          code: `${s.code}-${k}`,
          name: s.name === null ? null : `${s.name} ${k}`,
        }
  })
  return { ...network, sections }
}

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(longNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

type Table = ReturnType<typeof within>

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  const region = screen.getByRole("region", { name: "Table" })
  return { user, region, table: within(region) }
}

const sectionRows = (table: Table) =>
  table
    .getAllByRole("row")
    .filter((row: HTMLElement) => row.hasAttribute("aria-selected"))

const rowNumbers = (table: Table) =>
  sectionRows(table).map(
    (row: HTMLElement) => within(row).getAllByRole("cell")[0].textContent
  )

function scrollTo(region: HTMLElement, top: number) {
  const scroller = region.querySelector<HTMLElement>(
    "[data-slot=table-scroller]"
  )
  if (!scroller) throw new Error("no table scroller")
  act(() => {
    scroller.scrollTop = top
    fireEvent.scroll(scroller)
  })
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("a long table", { timeout: 30_000 }, () => {
  it("draws only the rows in view, and still counts and sums every section", async () => {
    const { table } = await openTable()
    expect(table.getByText(`${SECTIONS} of ${SECTIONS}`)).toBeVisible()
    expect(sectionRows(table).length).toBeLessThan(60)
    expect(rowNumbers(table)[0]).toBe("1")
    expect(table.getByText(`${SECTIONS} sections`)).toBeVisible()
  })

  it("tells a screen reader how many rows there are and where each stands", async () => {
    const { table } = await openTable()
    expect(table.getByRole("table")).toHaveAttribute(
      "aria-rowcount",
      String(SECTIONS + 2)
    )
    expect(sectionRows(table)[0]).toHaveAttribute("aria-rowindex", "2")
  })

  it("brings the last rows in when scrolled to the end", async () => {
    const { region, table } = await openTable()
    scrollTo(region, SECTIONS * 30)
    const numbers = rowNumbers(table)
    expect(numbers.at(-1)).toBe(String(SECTIONS))
    expect(numbers).not.toContain("1")
    expect(sectionRows(table).at(-1)).toHaveAttribute(
      "aria-rowindex",
      String(SECTIONS + 1)
    )
  })

  it("brings a section chosen elsewhere into view, and stays put on a scroll after", async () => {
    const { region, table } = await openTable()
    const last = longNetwork().sections.at(-1)
    if (!last) throw new Error("no section")
    const scroller = region.querySelector<HTMLElement>(
      "[data-slot=table-scroller]"
    )
    if (!scroller) throw new Error("no table scroller")
    Object.defineProperty(scroller, "scrollHeight", {
      value: SECTIONS * 30 + 57,
    })
    scroller.scrollTo = (to?: ScrollToOptions | number) => {
      if (typeof to === "object") scroller.scrollTop = to.top ?? 0
    }
    const go = { name: `Go to ${last.name ?? last.code} on the map` }
    expect(table.queryByRole("button", go)).toBeNull()
    act(() => useStudio.getState().selectSection(last.id))
    await waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0))
    act(() => void fireEvent.scroll(scroller))
    expect(await table.findByRole("button", go)).toBeInTheDocument()
    scrollTo(region, 0)
    expect(rowNumbers(table)[0]).toBe("1")
  })

  it("opens the group a section chosen elsewhere is folded in", async () => {
    window.history.replaceState(null, "", "/?g=first_seen")
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Fold 1931" }))
    act(() => useStudio.getState().selectSection("s-1"))
    expect(table.getByRole("button", { name: "Fold 1931" })).toBeVisible()
  })

  it("keeps a row ticked when it scrolls away and back", async () => {
    const { user, region, table } = await openTable()
    await user.click(table.getByRole("checkbox", { name: "Select Old route" }))
    await user.click(
      table.getByRole("checkbox", { name: "Select Alder to Birch 1" })
    )
    scrollTo(region, SECTIONS * 30)
    expect(
      table.queryByRole("checkbox", { name: "Select Old route" })
    ).toBeNull()
    scrollTo(region, 0)
    expect(
      table.getByRole("checkbox", { name: "Select Old route" })
    ).toBeChecked()
  })

  it("keeps a row whose cell is being edited while it is scrolled out of view", async () => {
    const { user, region, table } = await openTable()
    const row = table
      .getByRole("button", { name: "Go to Alder to Birch on the map" })
      .closest("tr") as HTMLElement
    await user.click(
      within(row).getByRole("button", { name: "12 in, edit Diameter" })
    )
    const typing = table.getByRole("spinbutton", {
      name: "Diameter of Alder to Birch",
    })
    await user.clear(typing)
    await user.type(typing, "14")
    scrollTo(region, SECTIONS * 30)
    const field = table.getByRole("spinbutton", {
      name: "Diameter of Alder to Birch",
    })
    expect(field).toHaveFocus()
    expect(field).toHaveValue(14)
    expect(rowNumbers(table).at(-1)).toBe(String(SECTIONS))
  })

  it("draws only the rows in view of a group opened in full", async () => {
    const { user, region, table } = await openTable()
    await user.click(table.getByRole("button", { name: /^Group/ }))
    await user.click(await screen.findByRole("menuitem", { name: /^Length/ }))
    await user.click(
      table.getByRole("button", { name: `Show ${SECTIONS - 3} more` })
    )
    expect(sectionRows(table).length).toBeLessThan(60)
    scrollTo(region, SECTIONS * 30)
    expect(rowNumbers(table).at(-1)).toBe(String(SECTIONS))
  })
})
