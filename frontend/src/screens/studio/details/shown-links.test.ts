import { describe, expect, it } from "vitest"

import type { ProposedEnd, SectionLink } from "@/data/schema"

import { shownLinks } from "./shown-links"

const end = (id: string, maps = 0): ProposedEnd => ({
  id,
  kind: "end",
  otherSectionId: `gone-${id}`,
  score: 0.9,
  citations: Array.from({ length: maps }, (_, n) => ({
    source: `Map ${n}`,
    role: n === 0 ? ("map_shows" as const) : ("map_omits" as const),
  })),
})
const link: SectionLink = {
  id: "l1",
  relation: "same_as",
  otherSectionId: "s-2",
  status: "confirmed",
}

describe("the links a section's Details shows", () => {
  it("are the section's own, and not read, while its detail is not there", () => {
    const shown = shownLinks({ proposedEnds: [end("a")], links: [link] }, null)
    expect(shown.read).toBe(false)
    expect(shown.ends.map((e) => e.id)).toEqual(["a"])
    expect(shown.ends[0].citations).toEqual([])
    expect(shown.links).toEqual([link])
  })

  it("take a proposed end in full from the detail, with its maps", () => {
    const shown = shownLinks(
      { proposedEnds: [end("a")] },
      { claims: [], proposedEnds: [end("a", 2)], links: [link] }
    )
    expect(shown.read).toBe(true)
    expect(shown.ends[0].citations).toHaveLength(2)
    expect(shown.links).toEqual([link])
  })

  it("drop an end the section no longer has, though an older detail still holds it", () => {
    const shown = shownLinks(
      { proposedEnds: [] },
      { claims: [], proposedEnds: [end("a", 2)] }
    )
    expect(shown.ends).toEqual([])
  })

  it("keep an end the detail does not hold yet, without maps", () => {
    const shown = shownLinks(
      { proposedEnds: [end("a"), end("b")] },
      { claims: [], proposedEnds: [end("a", 2)] }
    )
    expect(shown.ends.map((e) => [e.id, e.citations.length])).toEqual([
      ["a", 2],
      ["b", 0],
    ])
  })

  it("have no links when neither holds any", () => {
    expect(shownLinks({ proposedEnds: [] }, undefined).links).toEqual([])
  })
})
