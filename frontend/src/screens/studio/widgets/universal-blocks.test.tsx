import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { WidgetBlock } from "@/data/agent/widget-spec"

import { Widget } from "./widget"
import { WidgetBlocks } from "./widget-blocks"

/*
 * Widgets show any data (the owner, 2026-12-15: "model designs, code fills"):
 * the model picks the block, the grouping, the columns and the title, so each
 * block must draw groups nobody designed for. Invented data only.
 */

const head = {
  tool: "count" as const,
  title: "Lines per voltage",
  source: "From store · every line",
  undo: false,
  actions: [],
}

function draw(blocks: WidgetBlock[], asTable = false) {
  const onPickGroup = vi.fn()
  render(
    <Widget spec={{ ...head, meta: null }}>
      <WidgetBlocks
        blocks={blocks}
        asTable={asTable}
        onPickGroup={onPickGroup}
      />
    </Widget>
  )
  return { onPickGroup }
}

const byVoltage: WidgetBlock = {
  kind: "bars",
  direction: "across",
  unit: "Lines",
  group: "Voltage",
  rows: [
    { label: "345 kV", value: 12 },
    { label: "230 kV", value: 30 },
    { label: null, value: 4 },
  ],
}

describe("bars, on any grouping", () => {
  it("words an electric network's groups as sent, Unknown last", async () => {
    const { onPickGroup } = draw([byVoltage])
    const names = screen.getAllByRole("button").map((b) => b.textContent)
    expect(names).toEqual([
      "345 kV 12 Lines",
      "230 kV 30 Lines",
      "Unknown 4 Lines",
    ])
    await userEvent.click(screen.getByRole("button", { name: /^345 kV/ }))
    expect(onPickGroup).toHaveBeenCalledWith("345 kV")
  })

  it("heads the table with the grouping and the unit it was sent", () => {
    draw([byVoltage], true)
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent)
    expect(heads.join("|")).toMatch(/Voltage.*\|.*Lines/)
  })

  it("reads every group in its table, past the bars a chart has room for", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({
      label: `${100 + i * 10} kV`,
      value: 12 - i,
    }))
    draw([{ ...byVoltage, rows: [...rows, { label: null, value: 4 }] }], true)
    // A header row, every group, and Unknown last.
    const body = screen.getAllByRole("row").slice(1)
    expect(
      body.map((r) => within(r).getAllByRole("cell")[0].textContent)
    ).toEqual(expect.arrayContaining(["100 kV", "210 kV", "Unknown"]))
    expect(body[12]).toHaveTextContent("Unknown")
  })

  it("reads every edition of an area chart in its table", () => {
    const points = Array.from({ length: 17 }, (_, i) => ({
      at: String(1929 + i * 4),
      values: { known: 100 + i },
    }))
    draw(
      [
        {
          kind: "area",
          unit: "km",
          series: [{ key: "known", label: "Owner known", colour: "chart-1" }],
          points,
        },
      ],
      true
    )
    expect(screen.getByRole("cell", { name: "1993" })).toBeInTheDocument()
  })

  it("heads the table with Group where no grouping was named", () => {
    draw([{ ...byVoltage, group: null }], true)
    expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Group")
  })

  it("draws one group as one bar", () => {
    draw([{ ...byVoltage, rows: [{ label: "115 kV", value: 3 }] }])
    expect(screen.getAllByRole("button")).toHaveLength(1)
  })

  it("says so when there is no group to draw", () => {
    draw([{ ...byVoltage, rows: [] }])
    expect(screen.queryByRole("button")).toBeNull()
    expect(screen.getByText("Nothing to show.")).toBeInTheDocument()
  })

  it("draws only the Unknown group when nothing is known", () => {
    draw([{ ...byVoltage, rows: [{ label: null, value: 9 }] }])
    expect(screen.getByRole("button", { name: /^Unknown/ })).toBeInTheDocument()
  })

  it("lays upright bars down when a name is too long to stand under one", () => {
    draw([
      {
        ...byVoltage,
        direction: "up",
        rows: [
          { label: "Northern Interconnect Transmission Co.", value: 7 },
          { label: "Ash", value: 2 },
        ],
      },
    ])
    // Lying down, each bar's name is in its button, read first.
    expect(
      screen.getByRole("button", {
        name: /^Northern Interconnect Transmission Co\. 7/,
      })
    ).toBeInTheDocument()
    expect(screen.getAllByRole("listitem")).toHaveLength(2)
  })

  it("keeps short names upright", () => {
    draw([{ ...byVoltage, direction: "up" }])
    // Upright, the names are drawn again under the bars.
    expect(screen.getAllByRole("list", { hidden: true })).toHaveLength(2)
  })

  it("tells a group named Unknown from the Unknown group", () => {
    draw([
      {
        ...byVoltage,
        rows: [
          { label: "Unknown", value: 2 },
          { label: null, value: 5 },
        ],
      },
    ])
    expect(screen.getAllByRole("button")).toHaveLength(2)
  })
})

const byOwner: WidgetBlock = {
  kind: "donut",
  total: "46 lines",
  unit: "Lines",
  group: "Owner",
  parts: [
    { label: "Ridge Power Co.", value: 20, state: "other" },
    { label: "Valley Electric", value: 14, state: "other" },
    { label: "Lake Grid", value: 8, state: "other" },
    { label: "Unknown", value: 4, state: "unknown" },
  ],
}

describe("a donut, on any grouping", () => {
  it("says a part's name as sent in the middle, never lowered", () => {
    draw([byOwner])
    expect(screen.getByTestId("donut-middle")).toHaveTextContent(
      /Ridge Power Co\. · 43%$/
    )
  })

  it("lowers the state words in the middle, as Figma has them", () => {
    draw([
      {
        ...byOwner,
        parts: [
          { label: "Cited", value: 3, state: "cited" },
          { label: "Unknown", value: 1, state: "unknown" },
        ],
      },
    ])
    expect(screen.getByTestId("donut-middle")).toHaveTextContent("cited · 75%")
  })

  it("gives each part that is not a state its own colour", () => {
    draw([byOwner])
    const swatches = screen
      .getAllByRole("listitem")
      .map((li) => li.querySelector("[aria-hidden]")?.className ?? "")
      .map((c) => /bg-[\w-]+/.exec(c)?.[0])
    expect(swatches).toEqual([
      "bg-chart-3",
      "bg-chart-1",
      "bg-chart-2",
      "bg-state-unknown",
    ])
  })

  it("heads the table with the grouping and the unit it was sent", () => {
    draw([byOwner], true)
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent)
    expect(heads.join("|")).toMatch(/Owner.*\|.*Lines/)
  })

  it.each([
    ["46 lines", "Lines"],
    ["2,324 sections", "Sections"],
    ["412 km", "km"],
    ["Every one", "Sections"],
  ])(
    "heads the table Part and, for a whole of %s, %s where none were named",
    (total, unit) => {
      draw([{ ...byOwner, total, unit: null, group: null }], true)
      const heads = screen.getAllByRole("columnheader")
      expect(heads[0]).toHaveTextContent("Part")
      expect(heads[1]).toHaveTextContent(unit)
    }
  )
})

describe("a table, of any rows", () => {
  // words: a table of the network's named lines, as the model may ask
  const columns = ["Pipeline", "Owner", "Sections", "Length"]

  it("draws named lines, not sections, with Unknown as its word", () => {
    draw([
      {
        kind: "table",
        columns,
        rows: [
          ["North line", "Alder Gas Co.", "3", "42 km"],
          ["South line", null, "1", "9 km"],
        ],
      },
    ])
    const rows = screen.getAllByRole("row")
    expect(within(rows[2]).getByText("Unknown")).toBeInTheDocument()
    // The summary: Unknown under Owner, the sums of the count and the length.
    expect(within(rows[3]).getByText("Unknown: 1")).toBeInTheDocument()
    expect(within(rows[3]).getByText("Sum: 4")).toBeInTheDocument()
    expect(within(rows[3]).getByText("Sum: 51 km")).toBeInTheDocument()
  })

  it("draws its head alone when no row was found", () => {
    draw([{ kind: "table", columns, rows: [] }])
    expect(screen.getAllByRole("columnheader")).toHaveLength(4)
    expect(screen.getAllByRole("row")).toHaveLength(2)
  })

  it("draws two columns sent with the same name", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {})
    draw([
      {
        kind: "table",
        columns: ["Name", "Year", "Year"],
        rows: [["A", "1931", "1937"]],
      },
    ])
    expect(screen.getByText("1931")).toBeInTheDocument()
    expect(screen.getByText("1937")).toBeInTheDocument()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("does not sum a voltage", () => {
    draw([
      {
        kind: "table",
        columns: ["Line", "Voltage"],
        rows: [
          ["Ridge tie", "345 kV"],
          ["Lake feeder", "115 kV"],
        ],
      },
    ])
    expect(screen.queryByText(/^Sum/)).toBeNull()
  })
})

describe("the other blocks, on any data", () => {
  it("draws a legend of one group, and of none", () => {
    draw([
      {
        kind: "legend",
        items: [{ label: "345 kV", count: 12, colour: "chart-1" }],
      },
    ])
    expect(screen.getByText("345 kV")).toBeInTheDocument()
  })

  it("draws facts of an electric line, Unknown as its word", () => {
    draw([
      {
        kind: "facts",
        rows: [
          { label: "Voltage", value: "345 kV", note: "1 map" },
          { label: "Operator", value: null, note: null },
        ],
        summary: null,
      },
    ])
    expect(screen.getByText("345 kV")).toBeInTheDocument()
    expect(screen.getByText("Unknown")).toBeInTheDocument()
  })

  it("draws an area over points that are not years", () => {
    draw([
      {
        kind: "area",
        unit: "km",
        series: [{ key: "a", label: "Drawn", colour: "chart-1" }],
        points: [
          { at: "Early", values: { a: 3 } },
          { at: "Late", values: { a: 5 } },
        ],
      },
    ])
    expect(screen.getByRole("img")).toHaveAccessibleName(
      "Drawn in km, from Early to Late"
    )
  })

  it("draws an area with no point", () => {
    draw([
      {
        kind: "area",
        unit: "km",
        series: [{ key: "a", label: "Drawn", colour: "chart-1" }],
        points: [],
      },
    ])
    expect(screen.getByText("Nothing to show.")).toBeInTheDocument()
  })

  it("draws two blocks in one widget, each whole", () => {
    draw([
      byVoltage,
      {
        kind: "table",
        columns: ["Line", "Voltage"],
        rows: [["Ridge tie", "345 kV"]],
      },
    ])
    expect(screen.getByRole("button", { name: /^230 kV/ })).toBeInTheDocument()
    expect(screen.getByRole("table")).toBeInTheDocument()
  })

  it("draws a chart's table twice when two charts are in one widget", () => {
    draw([byVoltage, byOwner], true)
    expect(screen.getAllByRole("table")).toHaveLength(2)
  })

  it("says what an area's point is, where the tool names it", () => {
    draw([
      {
        kind: "area",
        unit: "km",
        point: "decade",
        series: [{ key: "a", label: "Drawn", colour: "chart-1" }],
        points: [
          { at: "1930s", values: { a: 3 } },
          { at: "1940s", values: { a: 5 } },
        ],
      },
    ])
    expect(
      screen.getByRole("button", { name: "1930s decade: Drawn 3 km" })
    ).toBeInTheDocument()
  })

  it("says edition where the tool does not name the point", () => {
    draw([
      {
        kind: "area",
        unit: "km",
        series: [{ key: "a", label: "Drawn", colour: "chart-1" }],
        points: [
          { at: "1931", values: { a: 3 } },
          { at: "1937", values: { a: 5 } },
        ],
      },
    ])
    expect(
      screen.getByRole("button", { name: "1931 edition: Drawn 3 km" })
    ).toBeInTheDocument()
  })

  it("heads an area's table with its point, else When", () => {
    const area = {
      kind: "area" as const,
      unit: "km",
      series: [{ key: "a", label: "Drawn", colour: "chart-1" as const }],
      points: [{ at: "1930s", values: { a: 3 } }],
    }
    draw([{ ...area, point: "decade" }, area], true)
    const [first, second] = screen.getAllByRole("table")
    expect(within(first).getAllByRole("columnheader")[0]).toHaveTextContent(
      "Decade"
    )
    expect(within(second).getAllByRole("columnheader")[0]).toHaveTextContent(
      "When"
    )
  })

  it("draws a donut's legend with two parts of one name", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    draw([
      {
        kind: "donut",
        total: "5 lines",
        parts: [
          { label: "Ridge", value: 3, state: "other" },
          { label: "Ridge", value: 2, state: "other" },
        ],
      },
    ])
    expect(screen.getAllByRole("button", { name: /^Ridge/ })).toHaveLength(2)
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it("raises the first letter of the heads the tool sends lowercase", () => {
    draw(
      [
        { ...byVoltage, group: "first shown", unit: "sections" },
        { ...byOwner, group: "owner", unit: "km" },
        {
          kind: "area",
          unit: "km",
          point: "edition",
          series: [{ key: "a", label: "Drawn", colour: "chart-1" }],
          points: [{ at: "1931", values: { a: 3 } }],
        },
      ],
      true
    )
    const heads = screen.getAllByRole("table").map((t) =>
      within(t)
        .getAllByRole("columnheader")
        .map((h) => h.textContent)
        .join("|")
    )
    expect(heads[0]).toMatch(/First shown.*\|.*Sections/)
    expect(heads[1]).toMatch(/Owner.*\|.*km/)
    expect(heads[2]).toMatch(/^.*Edition.*\|/)
  })
})
