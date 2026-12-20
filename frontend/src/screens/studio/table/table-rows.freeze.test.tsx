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

type Table = ReturnType<typeof within>

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  return { user, table: within(screen.getByRole("region", { name: "Table" })) }
}

async function groupBy(
  user: ReturnType<typeof userEvent.setup>,
  table: Table,
  fact: RegExp
) {
  await user.click(table.getByRole("button", { name: /^Group/ }))
  await user.click(await screen.findByRole("menuitem", { name: fact }))
}

const sectionRows = (table: Table) =>
  table
    .getAllByRole("row")
    .filter((row: HTMLElement) => row.hasAttribute("aria-selected"))

const numbered = (table: Table): string[][] =>
  sectionRows(table).map((row: HTMLElement) => [
    within(row).getAllByRole("cell")[0].textContent ?? "",
    within(row).getByRole("button", { name: /^Go to .* on the map$/ })
      .textContent ?? "",
  ])

const rowOf = (table: Table, name: string) =>
  table
    .getByRole("button", { name: `Go to ${name} on the map` })
    .closest("tr") as HTMLElement

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe(
  "the table's rows, frozen before they are reshaped",
  { timeout: 30_000 },
  () => {
    it("numbers the rows from one in the order they are listed", async () => {
      const { table } = await openTable()
      expect(numbered(table)).toEqual([
        ["1", "Alder to Birch"],
        ["2", "Old route"],
        ["3", "Birch to Cedar"],
        ["4", "Dale to Elm"],
        ["5", "Unnamed section"],
      ])
    })

    it("numbers the rows by place after a sort, not by section", async () => {
      const { user, table } = await openTable()
      await user.click(table.getByRole("button", { name: "Diameter" }))
      await user.click(
        await screen.findByRole("menuitem", { name: "Sort Z to A" })
      )
      expect(numbered(table).map(([n]) => n)).toEqual(["1", "2", "3", "4", "5"])
      expect(numbered(table)[0][1]).toBe("Alder to Birch")
    })

    it("numbers grouped rows on from one group to the next", async () => {
      const { user, table } = await openTable()
      await groupBy(user, table, /First seen/)
      expect(numbered(table)).toEqual([
        ["1", "Alder to Birch"],
        ["2", "Old route"],
        ["3", "Birch to Cedar"],
        ["4", "Dale to Elm"],
        ["5", "Unnamed section"],
      ])
    })

    it("leaves a folded group's rows out of the numbers", async () => {
      const { user, table } = await openTable()
      await groupBy(user, table, /First seen/)
      await user.click(table.getByRole("button", { name: "Fold 1931" }))
      expect(numbered(table)).toEqual([
        ["1", "Birch to Cedar"],
        ["2", "Dale to Elm"],
        ["3", "Unnamed section"],
      ])
    })

    it("numbers on past a group cut at three, and after Show more", async () => {
      const { user, table } = await openTable()
      await groupBy(user, table, /Proposed pipeline/)
      expect(numbered(table).map(([n]) => n)).toEqual(["1", "2", "3", "4"])
      await user.click(table.getByRole("button", { name: "Show 1 more" }))
      expect(numbered(table).map(([n]) => n)).toEqual(["1", "2", "3", "4", "5"])
    })

    it("puts a group's head before its rows and Show more after them", async () => {
      const { user, table } = await openTable()
      await groupBy(user, table, /Proposed pipeline/)
      const order = table
        .getAllByRole("row")
        .slice(1, -1)
        .map((row: HTMLElement) =>
          row.hasAttribute("aria-selected")
            ? "section"
            : within(row).queryByRole("button", { name: /^Show \d+ more$/ })
              ? "more"
              : "group"
        )
      expect(order).toEqual([
        "group",
        "section",
        "group",
        "section",
        "section",
        "section",
        "more",
      ])
    })

    it("ticks a row from its box and marks it, and the box takes it off again", async () => {
      const { user, table } = await openTable()
      const box = table.getByRole("checkbox", { name: "Select Dale to Elm" })
      await user.click(box)
      expect([...useStudio.getState().selection]).toEqual(["s-3"])
      expect(rowOf(table, "Dale to Elm")).toHaveAttribute(
        "aria-selected",
        "true"
      )
      expect(rowOf(table, "Old route")).toHaveAttribute(
        "aria-selected",
        "false"
      )
      await user.click(box)
      expect(useStudio.getState().selection.size).toBe(0)
      expect(rowOf(table, "Dale to Elm")).toHaveAttribute(
        "aria-selected",
        "false"
      )
    })

    it("ticks rows across groups and marks each", async () => {
      const { user, table } = await openTable()
      await groupBy(user, table, /First seen/)
      await user.click(
        table.getByRole("checkbox", { name: "Select Old route" })
      )
      await user.click(
        table.getByRole("checkbox", { name: "Select Unnamed section" })
      )
      expect(
        sectionRows(table)
          .filter(
            (row: HTMLElement) => row.getAttribute("aria-selected") === "true"
          )
          .map(
            (row: HTMLElement) =>
              within(row).getByRole("button", { name: /^Go to / }).textContent
          )
      ).toEqual(["Old route", "Unnamed section"])
      expect(
        table.getByRole("checkbox", { name: "Select every section of 1931" })
      ).toHaveAttribute("aria-checked", "mixed")
    })

    it("keeps a cell edit open while another row is ticked", async () => {
      const { user, table } = await openTable()
      await user.click(
        within(rowOf(table, "Alder to Birch")).getByRole("button", {
          name: "12 in, edit Diameter",
        })
      )
      const field = table.getByRole("spinbutton", {
        name: "Diameter of Alder to Birch",
      })
      expect(field).toHaveFocus()
      act(() => useStudio.getState().select(["s-3"]))
      expect(
        table.getByRole("spinbutton", { name: "Diameter of Alder to Birch" })
      ).toBeInTheDocument()
    })

    it("lists one row per section and no other row has a box of its own", async () => {
      const { table } = await openTable()
      expect(sectionRows(table)).toHaveLength(5)
      expect(
        table.getAllByRole("checkbox", { name: /^Select (?!every)/ })
      ).toHaveLength(5)
    })
  }
)
