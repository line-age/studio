import { describe, expect, it } from "vitest"

import { sharedValues } from "./shared-values"

const sections = (attribute: string, ...values: (string | null)[]) =>
  values.map((value) => ({
    name: null,
    values: [{ attribute, value, proposals: 0 }],
  }))

describe("what several sections say about one attribute", () => {
  it("counts the known values, most common first, and the Unknown", () => {
    expect(
      sharedValues(
        "Diameter",
        sections("Diameter", "12 in", "16 in", null, "16 in", "8 in")
      )
    ).toEqual({
      known: [
        { value: "16 in", count: 2 },
        { value: "8 in", count: 1 },
        { value: "12 in", count: 1 },
      ],
      unknown: 1,
      one: null,
    })
  })

  it("is all Unknown when no section has a value, or a row for it", () => {
    expect(sharedValues("Voltage", sections("Voltage", null, null))).toEqual({
      known: [],
      unknown: 2,
      one: null,
    })
    expect(sharedValues("Voltage", [{ name: null, values: [] }]).unknown).toBe(
      1
    )
  })

  it("names the one value all share, and no one value while any is Unknown", () => {
    expect(sharedValues("Owner", sections("Owner", "A Gas", "A Gas")).one).toBe(
      "A Gas"
    )
    expect(
      sharedValues("Owner", sections("Owner", "A Gas", null)).one
    ).toBeNull()
  })

  it("says a status in plain words, and keeps store's word to edit", () => {
    const status = sharedValues("Status", sections("Status", "operational"))
    expect(status.known[0].value).toBe("In operation")
    expect(status.one).toBe("operational")
  })
})
