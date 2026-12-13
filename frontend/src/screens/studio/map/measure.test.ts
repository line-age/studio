import { describe, expect, it } from "vitest"

import {
  addPoint,
  endMeasure,
  measuredPath,
  measureWords,
  startMeasure,
  type LngLat,
} from "./measure"

const along = (...points: LngLat[]) => points.reduce(addPoint, startMeasure())

describe("measuring on the map", () => {
  it("asks for a first point until there are two", () => {
    expect(measureWords(startMeasure(), null)).toBe(
      "Click the map to start measuring"
    )
    expect(measureWords(along([-90, 35]), null)).toBe(
      "Click the map to start measuring"
    )
  })

  it("says one degree of latitude is about 111 km", () => {
    expect(measureWords(along([-90, 35], [-90, 36]), null)).toBe("111 km")
  })

  it("adds up every leg of the path", () => {
    // Two legs of one degree each along the equator: about 222 km.
    expect(measureWords(along([0, 0], [1, 0], [2, 0]), null)).toBe("222 km")
  })

  it("says a short distance to a tenth of a km", () => {
    expect(measureWords(along([0, 0], [0, 0.05]), null)).toBe("5.6 km")
  })

  it("runs on to the pointer while open, and not once ended", () => {
    const open = along([-90, 35])
    expect(measuredPath(open, [-90, 36])).toEqual([
      [-90, 35],
      [-90, 36],
    ])
    expect(measureWords(open, [-90, 36])).toBe("111 km")
    const ended = endMeasure(along([-90, 35], [-90, 36]))
    expect(measuredPath(ended, [-80, 40])).toHaveLength(2)
  })

  it("drops the point a double click adds twice, and takes no more", () => {
    const ended = endMeasure(along([-90, 35], [-90, 36], [-90, 36]))
    expect(ended).toEqual({
      points: [
        [-90, 35],
        [-90, 36],
      ],
      done: true,
    })
    expect(addPoint(ended, [-89, 36])).toBe(ended)
  })
})
