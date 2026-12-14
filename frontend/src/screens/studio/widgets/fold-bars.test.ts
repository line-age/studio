import { describe, expect, it } from "vitest"

import { foldBars } from "./fold-bars"

const rows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ label: `G${i + 1}`, value: 10 - i }))

describe("the bars a chart draws", () => {
  it("draws every group when there are seven or fewer", () => {
    expect(foldBars(rows(7)).map((b) => b.label)).toEqual(
      rows(7).map((r) => r.label)
    )
  })

  it("folds the rest into n others past seven", () => {
    const bars = foldBars(rows(10))
    expect(bars).toHaveLength(7)
    expect(bars[6]).toEqual({
      label: "4 others",
      value: 4 + 3 + 2 + 1,
      unknown: false,
      keys: ["G7", "G8", "G9", "G10"],
    })
  })

  it("keeps Unknown its own bar, last, even where it was sent first", () => {
    const bars = foldBars([{ label: null, value: 412 }, ...rows(3)])
    expect(bars.at(-1)).toEqual({
      label: "Unknown",
      value: 412,
      unknown: true,
      keys: ["Unknown"],
    })
    expect(bars).toHaveLength(4)
  })

  it("counts Unknown among the seven, never folding it", () => {
    const bars = foldBars([...rows(9), { label: null, value: 5 }])
    expect(bars).toHaveLength(7)
    expect(bars[5].label).toBe("4 others")
    expect(bars[6].unknown).toBe(true)
  })
})
