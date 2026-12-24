import { describe, expect, it } from "vitest"

import { sharedValues } from "./shared-values"

const sections = (attribute: string, ...values: (string | null)[]) =>
  values.map((value) => ({ values: [{ attribute, value, proposals: 0 }] }))

describe("what several sections say about one attribute", () => {
  it("lists the known values, most common first, and counts the Unknown", () => {
    expect(
      sharedValues(
        "Diameter",
        sections("Diameter", "12 in", "16 in", null, "16 in")
      )
    ).toEqual({ words: "16 in, 12 in", unknown: "1 of 4 Unknown", one: null })
  })

  it("is Unknown when no section has a value, or a row for it", () => {
    const none = { words: null, unknown: undefined, one: null }
    expect(sharedValues("Voltage", sections("Voltage", null, null))).toEqual(
      none
    )
    expect(sharedValues("Voltage", [{ values: [] }])).toEqual(none)
  })

  it("names the one value all share, and no one value while any is Unknown", () => {
    expect(sharedValues("Owner", sections("Owner", "A Gas", "A Gas")).one).toBe(
      "A Gas"
    )
    expect(
      sharedValues("Owner", sections("Owner", "A Gas", null)).one
    ).toBeNull()
  })

  it("names three and counts the rest", () => {
    expect(
      sharedValues(
        "Diameter",
        sections("Diameter", "30 in", "8 in", "12 in", "6 in", "10 in")
      ).words
    ).toBe("6 in, 8 in, 10 in and 2 more")
  })

  it("keeps values that hold a comma apart", () => {
    expect(
      sharedValues("Owner", sections("Owner", "A Gas, Inc.", "B Gas")).words
    ).toBe("A Gas, Inc.; B Gas")
  })

  it("says a status in plain words", () => {
    expect(
      sharedValues("Status", sections("Status", "operational")).words
    ).toBe("In operation")
  })
})
