import { describe, expect, it } from "vitest"

import { spreadWidths } from "./spread-widths"

const widths = (columns: { width: number }[]) => columns.map((c) => c.width)

describe("columns spread across the drawer", () => {
  it("shares the spare room in proportion, reaching the edge exactly", () => {
    const spread = spreadWidths(
      [{ width: 100 }, { width: 200 }, { width: 101 }],
      1000
    )
    expect(widths(spread)).toEqual([249, 498, 253])
    expect(widths(spread).reduce((a, b) => a + b)).toBe(1000)
  })

  it("never makes a column narrower than it is, a resized one included", () => {
    const spread = spreadWidths([{ width: 64 }, { width: 400 }], 600)
    expect(widths(spread)[0]).toBeGreaterThanOrEqual(64)
    expect(widths(spread)[1]).toBeGreaterThanOrEqual(400)
  })

  it("leaves the widths as they are when the columns are wider than the room", () => {
    expect(widths(spreadWidths([{ width: 300 }, { width: 300 }], 500))).toEqual(
      [300, 300]
    )
  })

  it("leaves them as they are before the drawer is measured", () => {
    expect(widths(spreadWidths([{ width: 120 }], 0))).toEqual([120])
  })
})
