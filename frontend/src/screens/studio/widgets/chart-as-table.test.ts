import { describe, expect, it } from "vitest"

import { chartAsTable } from "./chart-as-table"

describe("a chart read as a table", () => {
  it("lists bars with Unknown last, as the chart draws them", () => {
    const table = chartAsTable({
      kind: "bars",
      direction: "up",
      unit: "Sections",
      rows: [
        { label: null, value: 412 },
        { label: "6 in", value: 67 },
      ],
    })
    expect(table.columns).toEqual(["Group", "Sections"])
    expect(table.rows).toEqual([
      ["6 in", "67"],
      [null, "412"],
    ])
  })

  it("gives an area chart a row per edition and a column per series", () => {
    const table = chartAsTable({
      kind: "area",
      unit: "km",
      series: [
        { key: "known", label: "Owner known", colour: "chart-1" },
        { key: "unknown", label: "Owner Unknown", colour: "unknown" },
      ],
      points: [{ at: "1950", values: { known: 6900 } }],
    })
    expect(table.columns).toEqual(["When", "Owner known", "Owner Unknown"])
    expect(table.rows).toEqual([["1950", "6,900", null]])
  })

  it("puts the Unknown part of a donut last", () => {
    const table = chartAsTable({
      kind: "donut",
      total: "3 sections",
      parts: [
        { label: "Unknown", value: 1, state: "unknown" },
        { label: "Cited", value: 2, state: "cited" },
      ],
    })
    expect(table.rows.map((r) => r[0])).toEqual(["Cited", null])
  })
})
