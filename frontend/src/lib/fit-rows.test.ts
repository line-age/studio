import { describe, expect, it } from "vitest"

import { fitRows } from "./fit-rows"

const line = { more: 60, room: 300, gap: 6, rows: 2 }

describe("how many pills stand in two rows", () => {
  it("shows all of them when they fit, with no room kept for the count", () => {
    expect(fitRows({ ...line, widths: [147, 147, 147, 147] })).toBe(4)
  })

  it("keeps room for the count once one does not fit", () => {
    expect(fitRows({ ...line, widths: [147, 147, 147, 147, 80] })).toBe(3)
  })

  it("wraps before a pill that is wider than what is left of the row", () => {
    expect(fitRows({ ...line, widths: [100, 250, 100, 100] })).toBe(1)
  })

  it("shows none when the first leaves no room for the count", () => {
    expect(fitRows({ ...line, rows: 1, widths: [290, 290] })).toBe(0)
  })

  it("shows none of nothing", () => {
    expect(fitRows({ ...line, widths: [] })).toBe(0)
  })
})
