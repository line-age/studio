import { describe, expect, it } from "vitest"

import { acrossKm, mapViewOf, mapViewWords, placeKind } from "./map-view"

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

  it("names a town close in, the state further out, and nothing across many states", () => {
    expect(placeKind([-97, 35, -96, 36])).toBe("place")
    expect(placeKind([-100, 34, -95, 37])).toBe("region")
    expect(placeKind([-125, 25, -67, 49])).toBeNull()
    expect(mapViewWords("Oklahoma", [-100, 34, -95, 37]).value).toBe("Oklahoma")
  })
})

describe("the map view sent with a question", () => {
  it("keeps a view on the globe as it is", () => {
    expect(mapViewOf([-97, 35, -96, 36], false, null)?.bounds).toEqual([
      -97, 35, -96, 36,
    ])
  })

  it("brings a view on a copy of the world back onto the globe", () => {
    expect(mapViewOf([263, 35, 264, 36], false, null)?.bounds).toEqual([
      -97, 35, -96, 36,
    ])
  })

  it("cuts a view wider than the world, or past a pole, at the globe's edge", () => {
    expect(mapViewOf([-250, -95, 140, 95], false, null)?.bounds).toEqual([
      -180, -90, 180, 90,
    ])
    expect(mapViewOf([170, 10, 200, 20], false, null)?.bounds).toEqual([
      170, 10, 180, 20,
    ])
  })
})
