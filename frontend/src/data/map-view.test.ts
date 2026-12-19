import { describe, expect, it } from "vitest"

import { acrossKm, mapViewWords } from "./map-view"

describe("the map view's words", () => {
  it("measures the map across its middle, narrower away from the equator", () => {
    expect(acrossKm([0, -1, 1, 1])).toBe(111)
    expect(acrossKm([-97, 35, -96, 36])).toBe(91)
    // Never 0 km: a map that close is "about 1 km across".
    expect(acrossKm([0, 0, 0.001, 0.001])).toBe(1)
  })

  it("calls the view by its place, or by what it is when no place is named", () => {
    expect(mapViewWords("Sampleton", [-97, 35, -96, 36])).toEqual({
      value: "Around Sampleton",
      note: "about 91 km across",
    })
    expect(mapViewWords(null, [-97, 35, -96, 36]).value).toBe(
      "This part of the map"
    )
  })
})
