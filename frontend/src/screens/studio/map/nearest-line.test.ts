import { describe, expect, it } from "vitest"

import type { Point } from "./lasso"
import { nearestLine } from "./nearest-line"

const line = (id: string, faint: boolean, ...points: Point[]) => ({
  id,
  faint,
  paths: [points],
})

describe("the line under the pointer", () => {
  it("is the nearest one, not the one drawn on top", () => {
    const top = line("top", false, [0, 6], [100, 6])
    const under = line("under", false, [0, 0], [100, 0])
    expect(nearestLine([50, 1], [top, under])).toBe("under")
    expect(nearestLine([50, 5], [top, under])).toBe("top")
  })

  it("is the one at full strength where a faint one runs in the same place", () => {
    const faint = line("faint", true, [0, 0], [100, 0])
    const strong = line("strong", false, [0, 1], [100, 1])
    expect(nearestLine([50, 0], [faint, strong])).toBe("strong")
  })

  it("is the faint one when the pointer is on it and the other is apart", () => {
    const faint = line("faint", true, [0, 0], [100, 0])
    const strong = line("strong", false, [0, 6], [100, 6])
    expect(nearestLine([50, 0], [strong, faint])).toBe("faint")
  })

  it("measures to a line's end, not to where it would run on", () => {
    const ends = line("ends", false, [0, 0], [10, 0])
    const passes = line("passes", false, [20, -5], [20, 5])
    expect(nearestLine([17, 0], [ends, passes])).toBe("passes")
  })

  it("measures every part of a line in several parts, and a part of no length", () => {
    const parts = {
      id: "parts",
      faint: false,
      paths: [
        [
          [90, 90],
          [90, 90],
        ],
        [
          [0, 0],
          [10, 0],
        ],
      ] satisfies Point[][],
    }
    const other = line("other", false, [0, 8], [10, 8])
    expect(nearestLine([5, 1], [other, parts])).toBe("parts")
  })

  it("is nothing where there is no line", () => {
    expect(nearestLine([0, 0], [])).toBeNull()
  })
})
