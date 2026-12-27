import { describe, expect, it } from "vitest"

import { editionRows, NO_CRITERIA } from "@/data/derive"
import { testNetwork } from "@/test/network"

import { sectionFeatures, selectedFeatures } from "./section-features"

const network = testNetwork()
const every = editionRows(network, NO_CRITERIA.rule, network.sections)
const look = () => ({ color: "line", label: "" })
const draw = (options: Partial<Parameters<typeof sectionFeatures>[0]> = {}) =>
  sectionFeatures({
    every,
    shows: () => true,
    criteria: NO_CRITERIA,
    hidden: new Set(),
    look,
    ...options,
  })
const ids = (features: { properties: { id: string } }[]) =>
  features.map((f) => f.properties.id).sort()
const byId = (features: ReturnType<typeof draw>) =>
  Object.fromEntries(features.map((f) => [f.properties.id, f.properties]))

describe("what the map is given to draw", () => {
  it("draws every section on All, heavy in a pipeline and thin in none, none faint", () => {
    const drawn = byId(draw())
    expect(Object.keys(drawn).sort()).toEqual(ids(draw()))
    expect(Object.values(drawn).every((f) => !f.faint)).toBe(true)
    expect(drawn["s-1"].placed).toBe(true)
    // s-4 is only proposed for a pipeline: still thin.
    expect(drawn["s-4"].placed).toBe(false)
  })

  it("draws the rest of the network faint while one set is chosen", () => {
    const chosen = new Set(["s-1", "s-2"])
    const drawn = byId(draw({ shows: (id) => chosen.has(id) }))
    expect(drawn["s-1"].faint).toBe(false)
    expect(drawn["s-2"].faint).toBe(false)
    expect(drawn["s-3"].faint).toBe(true)
    expect(drawn["s-4"].faint).toBe(true)
  })

  it("dots a section with a fact Unknown and draws a fully cited one solid", () => {
    const drawn = byId(draw())
    // s-1 has its diameter and when it was built cited.
    expect(drawn["s-1"].unknown).toBe(false)
    expect(drawn["s-4"].unknown).toBe(true)
  })

  it("leaves out what the filters leave out, and a hidden pipeline's lines", () => {
    expect(
      ids(draw({ criteria: { ...NO_CRITERIA, changedOnly: true } }))
    ).toEqual(["s-2"])
    const shown = ids(draw({ hidden: new Set(["p-2"]) }))
    expect(shown).not.toContain("s-3")
    expect(shown).toContain("s-1")
    expect(shown).toContain("s-4")
  })

  it("gives each line the colour and label its look says", () => {
    const drawn = byId(
      draw({
        look: (s) =>
          s.pipelineId === "p-1"
            ? { color: "teal", label: "North line" }
            : { color: "line", label: "" },
      })
    )
    expect(drawn["s-1"]).toMatchObject({ color: "teal", label: "North line" })
    expect(drawn["s-3"]).toMatchObject({ color: "line", label: "" })
  })

  it("draws a line faint when its look says so, as the chat's fade does", () => {
    const drawn = byId(
      draw({
        look: (s) => ({ color: "line", label: "", faint: s.id !== "s-1" }),
      })
    )
    expect(drawn["s-1"].faint).toBe(false)
    expect(drawn["s-3"].faint).toBe(true)
  })
})

describe("what the map is given to draw as selected", () => {
  const select = (...selected: string[]) =>
    byId(
      selectedFeatures({
        every: [...every, ...every],
        selected: new Set(selected),
        rule: NO_CRITERIA.rule,
        look: (s) => ({ color: s.id, label: "North line", faint: true }),
      })
    )

  it("draws only the selected sections, each once", () => {
    const features = selectedFeatures({
      every: [...every, ...every],
      selected: new Set(["s-1", "s-4", "not-here"]),
      rule: NO_CRITERIA.rule,
      look,
    })
    expect(ids(features)).toEqual(["s-1", "s-4"])
  })

  it("keeps each line's weight, dots and colour", () => {
    const drawn = select("s-1", "s-4")
    const plain = byId(draw())
    for (const id of ["s-1", "s-4"]) {
      expect(drawn[id].placed).toBe(plain[id].placed)
      expect(drawn[id].unknown).toBe(plain[id].unknown)
      expect(drawn[id].color).toBe(id)
    }
    expect(drawn["s-1"].unknown).not.toBe(drawn["s-4"].unknown)
  })

  it("draws a faded line at full strength, and its label only once", () => {
    expect(select("s-1")["s-1"]).toMatchObject({ faint: false, label: "" })
  })
})
