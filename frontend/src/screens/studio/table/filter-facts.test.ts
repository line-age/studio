import { describe, expect, it } from "vitest"

import type { FilterRow } from "@/data/derive"

import { rowWords } from "./filter-facts"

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
