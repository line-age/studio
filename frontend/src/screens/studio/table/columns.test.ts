import { describe, expect, it } from "vitest"

import sample from "../../../../public/fixtures/sample.json"
import { GAS_WORDS, wordsOf } from "@/data/network-words"
import type { ListedSection } from "@/data/derive"
import { parseNetwork } from "@/data/schema"

import { columnsFor, groupOfColumn, type ColumnContext } from "./columns"
import { filterFacts } from "./filter-facts"

const quantities = (network: string) =>
  filterFacts(wordsOf({ network }))
    .filter((f) => f.type === "number" && f.key !== "length")
    .map((f) => [f.key, f.label, f.unit ?? null, f.plural])

describe("the table's quantity columns", () => {
  it("has one column per quantity the rules file gives the network", () => {
    expect(quantities("gas")).toEqual([
      ["diameter", "Diameter", "in", "diameters"],
    ])
    expect(quantities("electric")).toEqual([
      ["voltage", "Voltage", "kV", "voltages"],
    ])
    expect(quantities("oil")).toEqual([
      ["diameter", "Diameter", "in", "diameter values"],
    ])
    expect(quantities("road")).toEqual([
      ["gauge", "Gauge", null, "gauge values"],
      ["lanes", "Lanes", null, "lanes values"],
    ])
  })

  it("keys a quantity's column by its key, never by size", () => {
    expect(columnsFor(GAS_WORDS).map((c) => c.id)).toContain("diameter")
    expect(columnsFor(GAS_WORDS).map((c) => c.id)).not.toContain("size")
  })
})

describe("grouping by a quantity", () => {
  const network = parseNetwork(sample)
  const ctx: ColumnContext = {
    network,
    words: GAS_WORDS,
    editionYears: new Map(),
    statesOf: { get: () => undefined },
  }
  const diameter = columnsFor(GAS_WORDS).find((c) => c.id === "diameter")!
  const withDiameter = (
    row: Omit<ListedSection["values"][number], "attribute" | "proposals">
  ): ListedSection => ({
    ...network.sections[0],
    values: [
      ...network.sections[0].values.filter((v) => v.attribute !== "Diameter"),
      { attribute: "Diameter", proposals: 0, ...row },
    ],
  })

  it("orders a size by its number", () => {
    const group = groupOfColumn(
      diameter,
      withDiameter({ value: "10 in", num: 10 }),
      ctx
    )
    expect(group).toEqual({ id: "10 in", label: "10 in", order: 10 })
  })

  it("puts sizes whose sources disagree under their words, with no number to order by", () => {
    const group = groupOfColumn(
      diameter,
      withDiameter({ value: "10 in, 12 in", num: 10, conflict: true }),
      ctx
    )
    expect(group).toEqual({
      id: "10 in, 12 in",
      label: "10 in, 12 in",
      order: "10 in, 12 in",
    })
  })
})
