import { describe, expect, it } from "vitest"

import { factOf, FACTS } from "./fact-catalogue"

describe("the fact catalogue", () => {
  it("types the rules file's facts by how a filter compares them", () => {
    expect(factOf("owner")).toEqual({
      key: "owner",
      type: "text",
      workedOut: false,
    })
    expect(factOf("diameter")).toMatchObject({ type: "number", unit: "in" })
    expect(factOf("status")?.type).toBe("enum")
  })

  it("leaves out what no filter can compare: a line's shape, a link", () => {
    expect(factOf("route")).toBeUndefined()
    expect(factOf("serves")).toBeUndefined()
  })

  it("adds the facts Studio works out, marked as such", () => {
    expect(factOf("first_seen")).toEqual({
      key: "first_seen",
      type: "year",
      workedOut: true,
    })
    expect(factOf("length")).toMatchObject({
      type: "number",
      unit: "km",
      workedOut: true,
    })
  })

  it("names each fact once", () => {
    const keys = FACTS.map((fact) => fact.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
