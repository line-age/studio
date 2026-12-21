import { describe, expect, it } from "vitest"

import { tableSums } from "./table-sums"

describe("the summary line of a widget's table", () => {
  it("counts the groups and sums every amount behind a chart", () => {
    const { types, sums } = tableSums(
      ["Diameter", "Sections", "km"],
      [
        ["6 in", "67", "1,040"],
        ["8 in", "290", "3,610"],
        [null, "412", "5,870"],
      ],
      true
    )
    expect(types).toEqual(["number", "number", "number"])
    expect(sums).toEqual(["3 groups", "Sum: 769", "Sum: 10,520"])
  })

  it("counts Unknown and sums a length with its unit, as the Table does", () => {
    const { types, sums } = tableSums(
      ["Section", "Owner", "Length"],
      [
        ["Wexby to Castell", "Harlow Gas", "212 km"],
        ["Orrin to Pell Creek", null, "151 km"],
      ],
      false
    )
    expect(types).toEqual(["text", "text", "number"])
    expect(sums).toEqual(["", "Unknown: 1", "Sum: 363 km"])
  })

  it("never sums a year or a size, though each is a number", () => {
    const { types, sums } = tableSums(
      ["Section", "Diameter", "First seen"],
      [
        ["Alpha", "16 in", "1947"],
        ["Beta", "20 in", "1950"],
      ],
      false
    )
    expect(types).toEqual(["text", "number", "number"])
    expect(sums).toEqual(["", "", ""])
  })

  it("does not add amounts in different units", () => {
    const { sums } = tableSums(
      ["Section", "Length"],
      [
        ["Alpha", "12 km"],
        ["Beta", "3 mi"],
      ],
      false
    )
    expect(sums).toEqual(["", ""])
  })

  it("says one group in the singular", () => {
    expect(
      tableSums(["Part", "Sections"], [["Cited", "4"]], true).sums
    ).toEqual(["1 group", "Sum: 4"])
  })

  it("sums a table by group as the Agent heads it, Km and Miles included", () => {
    // words: the Agent's heading for a count of named lines
    const columns = ["Owner", "Pipelines", "Km"]
    const { sums } = tableSums(
      columns,
      [
        ["Harlow Gas", "3", "1,040"],
        [null, "2", "60"],
      ],
      false
    )
    expect(sums).toEqual(["Unknown: 1", "Sum: 5", "Sum: 1,100"])
    expect(
      tableSums(["Owner", "Miles"], [["Harlow Gas", "12"]], false).sums
    ).toEqual(["", "Sum: 12"])
  })
})
