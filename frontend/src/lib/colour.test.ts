import { describe, expect, it } from "vitest"

import { colourDistance, hexToHsv, hsvToHex, readHex } from "./colour"

describe("a colour code", () => {
  it("reads long and short codes, with or without the #", () => {
    expect(readHex(" 2F7D6B ")).toBe("#2f7d6b")
    expect(readHex("#0af")).toBe("#00aaff")
  })

  it("refuses anything else", () => {
    for (const text of ["", "#12", "green", "#12345g"])
      expect(readHex(text)).toBeNull()
  })

  it("comes back the same after hue, saturation and brightness", () => {
    for (const hex of [
      "#000000",
      "#ffffff",
      "#808080",
      "#0891a5",
      "#5f9000",
      "#1a1f78",
      "#d922a8",
      "#6f4a22",
    ])
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
  })
})

it("measures how far apart two colours look", () => {
  expect(colourDistance("#2463df", "#2463df")).toBe(0)
  expect(colourDistance("#000000", "#ffffff")).toBeCloseTo(100, 0)
  expect(colourDistance("#2f6be0", "#2463df")).toBeLessThan(8)
  expect(colourDistance("#2f7d6b", "#2463df")).toBeGreaterThan(8)
})
