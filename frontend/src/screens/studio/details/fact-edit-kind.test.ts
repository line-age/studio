import { describe, expect, it } from "vitest"

import { factEditKind } from "./fact-edit-kind"

describe("the field a fact is edited in", () => {
  it("asks for any quantity in its rules file unit", () => {
    expect(factEditKind("Diameter")).toEqual({
      type: "quantity",
      units: ["in", "mm"],
      unit: "in",
    })
    expect(factEditKind("Voltage")).toEqual({
      type: "quantity",
      units: ["kV"],
      unit: "kV",
    })
  })

  it("asks for a count with no unit when the rules file gives none", () => {
    expect(factEditKind("Lanes")).toEqual({
      type: "quantity",
      units: [],
      unit: "",
    })
  })

  it("offers the network's names for a name and a year for the build date", () => {
    expect(factEditKind("Owner", ["Sample Gas Co."])).toEqual({
      type: "name",
      suggestions: ["Sample Gas Co."],
    })
    expect(factEditKind("Build date")).toEqual({ type: "year" })
  })
})
