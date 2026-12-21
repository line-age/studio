import { describe, expect, it } from "vitest"

import { across, labelled } from "./area-axis"

const at = (...years: string[]) => years.map((y) => ({ at: y, values: {} }))

describe("where an area chart's editions sit", () => {
  it("puts each point at its real year, so uneven gaps show", () => {
    expect(across(at("1929", "1937", "1963"))).toEqual([0, 8 / 34, 1])
  })

  it("spaces points evenly when they are not years", () => {
    expect(across(at("Spring", "Summer", "Autumn"))).toEqual([0, 0.5, 1])
  })

  it("puts one point alone in the middle", () => {
    expect(across(at("1929"))).toEqual([0.5])
  })

  it("says the first and last years and leaves out one too near another", () => {
    expect([...labelled([0, 0.05, 0.5, 0.97, 1])]).toEqual([0, 2, 4])
  })

  it("says more years on a wider chart, never two closer than a year's room", () => {
    const xs = [0, 0.06, 0.12, 0.5, 1]
    expect([...labelled(xs, 320)]).toEqual([0, 2, 3, 4])
    expect([...labelled(xs, 640)]).toEqual([0, 1, 2, 3, 4])
    expect([...labelled(xs, 200)]).toEqual([0, 3, 4])
  })
})
