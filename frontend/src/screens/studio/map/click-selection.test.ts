import { describe, expect, it } from "vitest"

import {
  addKeyName,
  holdsAddKey,
  mapClick,
  mapRightClick,
} from "./click-selection"

describe("mapClick", () => {
  it("selects one section on a plain click, whatever is selected", () => {
    expect(mapClick({ onSection: true, addKey: false, empty: true })).toBe(
      "select-one"
    )
    expect(mapClick({ onSection: true, addKey: false, empty: false })).toBe(
      "select-one"
    )
  })

  it("adds or takes off with the add key held", () => {
    expect(mapClick({ onSection: true, addKey: true, empty: false })).toBe(
      "toggle"
    )
  })

  it("opens the first section of a set as a single selection", () => {
    expect(mapClick({ onSection: true, addKey: true, empty: true })).toBe(
      "select-one"
    )
  })

  it("steps back on empty map, but not with the add key held", () => {
    expect(mapClick({ onSection: false, addKey: false, empty: false })).toBe(
      "step-back"
    )
    expect(mapClick({ onSection: false, addKey: true, empty: false })).toBe(
      "nothing"
    )
  })
})

describe("the add key", () => {
  it("is Cmd on a Mac, where Ctrl is a right click", () => {
    expect(addKeyName(true)).toBe("Cmd")
    expect(holdsAddKey({ metaKey: true, ctrlKey: false }, true)).toBe(true)
    expect(holdsAddKey({ metaKey: false, ctrlKey: true }, true)).toBe(false)
  })

  it("is Ctrl elsewhere", () => {
    expect(addKeyName(false)).toBe("Ctrl")
    expect(holdsAddKey({ metaKey: false, ctrlKey: true }, false)).toBe(true)
    expect(holdsAddKey({ metaKey: true, ctrlKey: false }, false)).toBe(false)
  })
})

describe("mapRightClick", () => {
  // As everywhere else, a right click acts on what it lands on: a line not
  // yet selected is selected first, so its menu has something to offer.
  it("selects a line that is not selected, then opens its menu", () => {
    expect(mapRightClick({ onSection: true, selected: false })).toBe(
      "select-then-menu"
    )
  })

  it("keeps the selection when the line is already in it", () => {
    expect(mapRightClick({ onSection: true, selected: true })).toBe("menu")
  })

  it("keeps the selection on empty map", () => {
    expect(mapRightClick({ onSection: false, selected: false })).toBe("menu")
  })
})
