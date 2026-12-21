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
