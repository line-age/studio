import { describe, expect, it } from "vitest"

import {
  factKeyIn,
  factLabel,
  factOf,
  FACTS,
  quantitiesOf,
  statedFacts,
  statedKeyOf,
  lineAttributes,
  sectionAttributes,
} from "./fact-catalogue"
import { ELECTRIC_WORDS, GAS_WORDS, wordsOf } from "./network-words"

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

describe("the facts a source states of a section", () => {
  it.each([
    ["gas", ["name", "owner", "operator", "diameter"]],
    ["electric", ["name", "owner", "operator", "voltage"]],
    ["road", ["name", "owner", "operator", "gauge", "lanes"]],
    [
      undefined,
      ["name", "owner", "operator", "diameter", "voltage", "gauge", "lanes"],
    ],
  ])(
    "on %s are the network's own, as the Agent lists them",
    (network, facts) => {
      expect(statedFacts(network)).toEqual(facts)
    }
  )

  it.each([
    ["gas", ["Diameter"]],
    ["electric", ["Voltage"]],
    ["road", ["Gauge", "Lanes"]],
  ])("a section on %s lists its own size among the rest", (network, sizes) => {
    expect(sectionAttributes(network)).toEqual([
      "Owner",
      "Operator",
      ...sizes,
      "Status",
      "Build date",
      "First seen",
      "Last seen",
      "Geometry",
    ])
  })

  it("lists what a whole line can have, and no section's size", () => {
    expect(lineAttributes("gas")).toEqual([
      "Name",
      "Owner",
      "Operator",
      "Status",
    ])
  })

  it("names a fact by its key said plainly, and finds the key again", () => {
    expect(factLabel("flow_direction")).toBe("Flow direction")
    expect(statedKeyOf("Lanes")).toBe("lanes")
    expect(statedKeyOf("First seen")).toBeUndefined()
  })

  it("lists each network's quantities from the rules file", () => {
    expect(quantitiesOf("gas")).toEqual(["diameter"])
    expect(quantitiesOf("oil")).toEqual(["diameter"])
    expect(quantitiesOf("electric")).toEqual(["voltage"])
    expect(quantitiesOf("road")).toEqual(["gauge", "lanes"])
  })

  it("reads an older link's size as the network's own quantity", () => {
    expect(factKeyIn("size", GAS_WORDS)).toBe("diameter")
    expect(factKeyIn("size", ELECTRIC_WORDS)).toBe("voltage")
    expect(factKeyIn("size", wordsOf({ network: "oil" }))).toBe("diameter")
    expect(factKeyIn("size", wordsOf({ network: "road" }))).toBe("gauge")
    expect(factKeyIn("size", { ...GAS_WORDS, key: "nowhere" })).toBe("size")
    expect(factKeyIn("owner", GAS_WORDS)).toBe("owner")
  })
})
