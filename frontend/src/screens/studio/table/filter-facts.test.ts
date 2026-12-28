import { describe, expect, it } from "vitest"

import type { FilterRow } from "@/data/derive"

import { newRow, rowWords, type FilterFact } from "./filter-facts"

const row: FilterRow = {
  fact: "diameter",
  comparison: "at-least",
  values: [],
  low: 16,
  high: null,
  inAnyGroup: false,
  from: "agent",
}

describe("a filter row in words", () => {
  it("reads as a sentence: the fact, how it compares, the value", () => {
    expect(rowWords(row)).toBe("Diameter at least 16")
  })

  it("says when it keeps sections whose value is Unknown", () => {
    expect(rowWords({ ...row, keepsUnknown: true })).toBe(
      "Diameter at least 16 or Unknown"
    )
  })
})

describe("a row about a day", () => {
  const created: FilterFact = {
    key: "added",
    label: "Created",
    type: "date",
    plural: "days",
  }

  it("starts as a range, and reads as days", () => {
    const from = {
      ...newRow(created),
      comparison: "at-least" as const,
      low: "2026-11-13",
    }
    expect(newRow(created).comparison).toBe("between")
    expect(rowWords(from, undefined, () => "Created", created)).toBe(
      "Created is on or after 13 Nov 2026"
    )
  })
})
