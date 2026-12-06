import { describe, expect, it } from "vitest"

import { statesOf } from "./us-states"

// Read through Vite, not imported: the file is outside this folder, so the image's
// build (which holds this folder only) must not need it to check types.
interface SharedCase {
  name: string
  lines: number[][][]
  states: string[]
}
const SHARED = import.meta.glob<{ cases: SharedCase[] }>(
  "../../../agent/data/states-cases.json",
  { eager: true, import: "default" }
)
const shared = Object.values(SHARED)[0]

describe("statesOf", () => {
  it("places a line inside one state", () => {
    expect(
      statesOf({
        type: "LineString",
        coordinates: [
          [-84.39, 33.75],
          [-83.63, 32.84],
        ],
      })
    ).toEqual(["Georgia"])
  })

  it("finds every state a line crosses, between its points too", () => {
    // Two points far apart: Georgia is crossed only between them.
    expect(
      statesOf({
        type: "LineString",
        coordinates: [
          [-86.8, 33.5],
          [-81.0, 34.0],
        ],
      })
    ).toEqual(["Alabama", "Georgia", "South Carolina"])
  })

  it("places nothing off the map of the states", () => {
    expect(
      statesOf({
        type: "MultiLineString",
        coordinates: [
          [
            [-40, 30],
            [-39, 31],
          ],
        ],
      })
    ).toEqual([])
  })
})

// The Agent places a line with the same outlines (agent/src/worked_out/states.py): both sides
// check these invented lines, so they cannot drift apart.
describe("the states the Agent also gives", () => {
  it.each(shared.cases)("$name", ({ lines, states }) => {
    expect(
      statesOf({
        type: "MultiLineString",
        coordinates: lines as [number, number][][],
      })
    ).toEqual(states)
  })
})
