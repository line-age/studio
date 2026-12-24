import { describe, expect, it } from "vitest"

import { keepInView } from "./keep-in-view"

describe("a place clicked, when a panel changes the map's size", () => {
  it("goes back under the pointer when there is still map there", () => {
    expect(
      keepInView([200, 300], [400, 300], { width: 800, height: 600 })
    ).toEqual([-200, 0])
  })

  it("stops short of the edge when a panel now covers where it was", () => {
    expect(
      keepInView([900, 300], [1100, 300], { width: 800, height: 600 })
    ).toEqual([900 - 728, 0])
    expect(
      keepInView([100, 700], [100, 580], { width: 800, height: 400 })
    ).toEqual([0, 700 - 328])
  })
})
