import { describe, expect, it } from "vitest"

import { widgetSpec } from "./widget-spec"

const base = {
  id: "w",
  tool: "filter",
  title: "Filter",
  blocks: [{ kind: "steps", steps: ["One"] }],
  source: "From store",
  undo: true,
  actions: [],
}

describe("what a tool may send for a widget", () => {
  it("takes one to three blocks and up to two actions", () => {
    expect(widgetSpec.safeParse(base).success).toBe(true)
    const two = [
      { id: "a", label: "Select 3" },
      { id: "b", label: "Show all 3" },
    ]
    expect(widgetSpec.safeParse({ ...base, actions: two }).success).toBe(true)
  })

  it("refuses a third action", () => {
    const three = ["a", "b", "c"].map((id) => ({ id, label: id }))
    expect(widgetSpec.safeParse({ ...base, actions: three }).success).toBe(
      false
    )
  })

  it("refuses no blocks and a fourth block", () => {
    expect(widgetSpec.safeParse({ ...base, blocks: [] }).success).toBe(false)
    const four = Array(4).fill(base.blocks[0])
    expect(widgetSpec.safeParse({ ...base, blocks: four }).success).toBe(false)
  })

  it("refuses a widget that does not say where it read from", () => {
    expect(widgetSpec.safeParse({ ...base, source: "" }).success).toBe(false)
  })

  it("refuses a block it does not know, and a table of five columns", () => {
    expect(
      widgetSpec.safeParse({ ...base, blocks: [{ kind: "html", html: "<b>" }] })
        .success
    ).toBe(false)
    const wide = { kind: "table", columns: ["a", "b", "c", "d", "e"], rows: [] }
    expect(widgetSpec.safeParse({ ...base, blocks: [wide] }).success).toBe(
      false
    )
  })

  it("refuses a tool it does not know", () => {
    expect(widgetSpec.safeParse({ ...base, tool: "delete" }).success).toBe(
      false
    )
  })
})
