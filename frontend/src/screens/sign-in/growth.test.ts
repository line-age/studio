import { describe, expect, it } from "vitest"

import { GROWTH, onPicture, PICTURE, YEARS } from "./growth"

describe("onPicture", () => {
  it("puts the picture's corners at its corners", () => {
    const [left, top] = onPicture([PICTURE.west, PICTURE.north])
    const [right, bottom] = onPicture([PICTURE.east, PICTURE.south])
    expect(left).toBeCloseTo(0)
    expect(top).toBeCloseTo(0)
    expect(right).toBeCloseTo(PICTURE.width)
    expect(bottom).toBeCloseTo(PICTURE.height)
  })

  it("draws the north closer together than the south, as the map does", () => {
    const y = (latitude: number) => onPicture([-97, latitude])[1]
    expect(y(45) - y(50)).toBeGreaterThan(y(25) - y(30))
  })
})

describe("GROWTH", () => {
  it("has every edition, oldest first, each with lines inside the picture", () => {
    expect(GROWTH.map((edition) => edition.year)).toEqual([...YEARS])
    for (const { paths } of GROWTH) {
      expect(paths.length).toBeGreaterThan(0)
      for (const path of paths) {
        const numbers = path.split(/[ML ]/).filter(Boolean).map(Number)
        numbers.forEach((n, index) => {
          expect(n).toBeGreaterThan(0)
          expect(n).toBeLessThan(index % 2 ? PICTURE.height : PICTURE.width)
        })
      }
    }
  })
})
