import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import type { WidgetSpec } from "@/data/agent/widget-spec"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentWidget } from "./agent-widget"

/*
 * A chart's groups are whatever the model grouped by, so a group may be
 * called what one of Studio's own presses is called ("map", "all",
 * "history", "search"). A bar still selects its group. Invented test network.
 */

beforeEach(() => {
  useStudio.setState({ selection: new Set(), chatView: null, tableOpen: false })
})

const byWord = (label: string): WidgetSpec => ({
  id: "w-words",
  tool: "count",
  title: "Sections per note",
  meta: null,
  blocks: [
    {
      kind: "bars",
      direction: "across",
      unit: "Sections",
      rows: [
        { label, value: 2 },
        { label: "Other", value: 1 },
      ],
    },
  ],
  source: "From store",
  undo: false,
  actions: [],
  sets: { [label]: ["s-1", "s-2"], Other: ["s-3"] },
})

it.each(["map", "all", "history", "search"])(
  "selects a group named %s, as any group",
  async (label) => {
    await renderInStudio(<AgentWidget spec={byWord(label)} />)
    await userEvent.click(
      screen.getByRole("button", { name: new RegExp(`^${label} `) })
    )
    expect([...useStudio.getState().selection].sort()).toEqual(["s-1", "s-2"])
    expect(useStudio.getState().tableOpen).toBe(false)
  }
)

/** A table of groups, as `show` sends one with group_by: the group, then its numbers. */
const tableOfGroups: WidgetSpec = {
  id: "w-groups",
  tool: "count",
  title: "Sections per owner",
  meta: null,
  blocks: [
    {
      kind: "table",
      columns: ["Owner", "Sections", "Length"],
      rows: [
        ["Alder Gas Co.", "2", "30 km"],
        ["Yew Fuel Co.", "1", "12 km"],
        [null, "1", "8 km"],
        ["Elm Works", "1", "4 km"],
      ],
    },
  ],
  source: "From store",
  undo: false,
  actions: [],
  // Elm Works was not sent: its row only shows.
  sets: {
    "Alder Gas Co.": ["s-1", "s-2"],
    "Yew Fuel Co.": ["s-3"],
    Unknown: ["s-4"],
  },
}

const selected = () => [...useStudio.getState().selection].sort()

describe("a table's rows, picked as bars are", () => {
  it("selects a row's sections by a click anywhere on it, with Undo", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    await userEvent.click(screen.getByRole("cell", { name: "30 km" }))
    expect(selected()).toEqual(["s-1", "s-2"])
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(selected()).toEqual([])
  })

  it("selects a row from the keyboard, by its name's button", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    await userEvent.tab()
    expect(screen.getByRole("button", { name: "Alder Gas Co." })).toHaveFocus()
    await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    expect(selected()).toEqual(["s-3"])
  })

  it("selects the Unknown group's row by its word", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    await userEvent.click(screen.getByRole("button", { name: "Unknown" }))
    expect(selected()).toEqual(["s-4"])
  })

  it("leaves a row whose sections were not sent plain", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    expect(screen.queryByRole("button", { name: "Elm Works" })).toBeNull()
    await userEvent.click(screen.getByRole("cell", { name: "Elm Works" }))
    expect(selected()).toEqual([])
  })

  it("marks the row picked while its sections stay selected", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    await userEvent.click(screen.getByRole("button", { name: "Yew Fuel Co." }))
    const row = screen
      .getByRole("button", { name: "Yew Fuel Co." })
      .closest("tr")
    expect(row).toHaveAttribute("aria-current", "true")
  })

  it("lights a row's sections on the map while pointed at", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    await userEvent.hover(screen.getByRole("cell", { name: "12 km" }))
    expect([...(useStudio.getState().pointedIds ?? [])]).toEqual(["s-3"])
    await userEvent.unhover(screen.getByRole("cell", { name: "12 km" }))
    expect(useStudio.getState().pointedIds).toBeNull()
  })

  it("sums a table of groups once, under its numbers", async () => {
    await renderInStudio(<AgentWidget spec={tableOfGroups} />)
    const [, foot] = screen.getAllByRole("rowgroup").slice(1)
    expect(within(foot).getAllByRole("row")).toHaveLength(1)
    expect(within(foot).getByText("Sum: 5")).toBeInTheDocument()
    expect(within(foot).getByText("Sum: 54 km")).toBeInTheDocument()
    expect(within(foot).getByText("Unknown: 1")).toBeInTheDocument()
    expect(screen.getAllByText(/^Sum:/)).toHaveLength(2)
  })
})

it("selects a group from a chart's table, as from its bar", async () => {
  await renderInStudio(
    <AgentWidget
      spec={{
        ...byWord("Ash"),
        meta: { kind: "switch", options: ["Chart", "Table"], chosen: "Table" },
      }}
    />
  )
  await userEvent.click(screen.getByRole("button", { name: "Ash" }))
  expect(selected()).toEqual(["s-1", "s-2"])
})

describe("picking while the left list shows fewer", () => {
  const pick = async (label: string) =>
    userEvent.click(
      screen.getByRole("button", { name: new RegExp(`^${label}`) })
    )

  it("selects every section the bar counts and lists all sections, with Undo", async () => {
    const north = { kind: "pipeline", id: "p-1" } as const
    useStudio.setState({ chosen: north })
    const spec = byWord("Alder")
    spec.sets = { Alder: ["s-1", "s-3", "s-4"] }
    await renderInStudio(<AgentWidget spec={spec} />)

    await pick("Alder ")

    expect(selected()).toEqual(["s-1", "s-3", "s-4"])
    expect(useStudio.getState().chosen).toEqual({ kind: "all" })
    expect(screen.getByText(/^Selected 3 sections/)).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Undo" }))

    expect(selected()).toEqual([])
    expect(useStudio.getState().chosen).toEqual(north)
  })

  it("lists all sections when they are selected already", async () => {
    useStudio.setState({
      chosen: { kind: "pipeline", id: "p-1" },
      selection: new Set(["s-1", "s-3"]),
    })
    const spec = byWord("Alder")
    spec.sets = { Alder: ["s-1", "s-3"] }
    await renderInStudio(<AgentWidget spec={spec} />)

    await pick("Alder ")

    expect(selected()).toEqual(["s-1", "s-3"])
    expect(useStudio.getState().chosen).toEqual({ kind: "all" })
  })

  it("keeps a filter, says how many it hides on every pick, and shows them on a press", async () => {
    useStudio.setState({ firstSeenEditions: ["ed-1931"] })
    const all = ["s-1", "s-2", "s-3", "s-4", "s-5"]
    const spec = byWord("Alder")
    spec.sets = { Alder: all }
    await renderInStudio(<AgentWidget spec={spec} />)

    await pick("Alder ")
    expect(selected().length).toBeLessThan(5)
    expect(screen.getByText(/hidden by your filters\.$/)).toBeVisible()

    await pick("Alder ")
    expect(screen.getByText(/^Already selected/)).toBeVisible()
    expect(screen.getByText(/hidden by your filters\.$/)).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Show them" }))
    expect(selected()).toEqual(all)
    expect(useStudio.getState().firstSeenEditions).toEqual([])
  })

  it("says why nothing was selected when the sections are not loaded", async () => {
    const spec = byWord("Alder")
    spec.sets = { Alder: ["elsewhere"] }
    await renderInStudio(<AgentWidget spec={spec} />)

    await pick("Alder ")

    expect(
      screen.getByText("1 section found is not in the data loaded here.")
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Show them" })).toBeNull()
  })
})

it("lights what Select would take while it is pointed at", async () => {
  const spec = byWord("Alder")
  spec.actions = [{ id: "select", label: "Select 2" }]
  spec.sets = { ...spec.sets, select: ["s-1", "s-2"] }
  await renderInStudio(<AgentWidget spec={spec} />)
  const press = screen.getByRole("button", { name: "Select 2" })

  await userEvent.hover(press)
  expect(useStudio.getState().pointedIds).toEqual(["s-1", "s-2"])
  await userEvent.unhover(press)
  expect(useStudio.getState().pointedIds).toBeNull()

  await userEvent.click(press)
  expect(selected()).toEqual(["s-1", "s-2"])
  expect(useStudio.getState().pointedIds).toBeNull()
})
