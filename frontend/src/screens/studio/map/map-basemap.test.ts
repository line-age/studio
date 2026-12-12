import { describe, expect, it } from "vitest"

import { solidStateBoundaries } from "./map-basemap"

function fakeMap(layers: string[]) {
  const set: [string, string, unknown][] = []
  return {
    set,
    getLayer: (id: string) => (layers.includes(id) ? { id } : undefined),
    setPaintProperty: (layer: string, name: string, value: unknown) =>
      set.push([layer, name, value]),
  }
}

describe("solidStateBoundaries", () => {
  it("draws the state boundaries solid and lighter, so only proposals are dashed", () => {
    const map = fakeMap(["admin-1-boundary", "admin-1-boundary-bg"])
    solidStateBoundaries(map)
    expect(map.set).toEqual([
      ["admin-1-boundary", "line-dasharray", [1, 0]],
      ["admin-1-boundary", "line-opacity", 0.6],
    ])
  })

  it("leaves a style without them alone", () => {
    const map = fakeMap([])
    solidStateBoundaries(map)
    expect(map.set).toEqual([])
  })
})
