import { describe, expect, it } from "vitest"

import { testNetwork } from "@/test/network"

import { sectionLabel } from "./derive"
import { GAS_WORDS } from "./network-words"
import type { QuestionItem } from "./question"
import { askedAbout } from "./reference"
import { parseNetwork } from "./schema"

const network = parseNetwork(testNetwork())
const asked = (...about: QuestionItem[]) =>
  askedAbout(about, network, GAS_WORDS).map(({ kind, name, detail }) =>
    [kind, name, detail].filter(Boolean).join(" | ")
  )
const section = (id: string): QuestionItem => ({ kind: "section", id })
const north = network.sections.filter((s) => s.pipelineId === "p-1")

describe("what a sent question was about", () => {
  it("names one section by its own name", () => {
    expect(asked(section("s-1"))).toEqual(["section | Alder to Birch"])
  })

  it("draws a section sent twice once", () => {
    expect(asked(section("s-1"), section("s-1"))).toEqual([
      "section | Alder to Birch",
    ])
  })

  it("names sections one by one, though a pipeline holds them all today", () => {
    expect(asked(...north.map((s) => section(s.id)))).toEqual(
      north.map((s) => `section | ${sectionLabel(s)}`)
    )
  })

  it("says whole only when the pipeline itself was sent", () => {
    expect(asked({ kind: "pipeline", id: "p-1" })).toEqual([
      "pipeline | North line | whole pipeline",
    ])
  })

  it("counts sections once there are too many to name", () => {
    const many = Array.from({ length: 21 }, (_, i) => ({
      ...network.sections[0],
      id: `m-${i}`,
    }))
    const about = many.map((s) => section(s.id))
    const wide = { ...network, sections: many }
    expect(askedAbout(about.slice(1), wide, GAS_WORDS)).toHaveLength(20)
    expect(askedAbout(about, wide, GAS_WORDS)).toEqual([
      { key: "counted:sections", kind: "sections", name: "21 sections" },
    ])
  })

  it("names sections of no pipeline one by one", () => {
    const loose = network.sections.filter((s) => s.pipelineId === null)
    expect(asked(...loose.map((s) => section(s.id)))).toHaveLength(loose.length)
  })

  it("names a claim, a source and a proposal by what they are on", () => {
    expect(
      asked(
        {
          kind: "claim",
          id: null,
          on: { sectionId: "s-1", attribute: "Diameter" },
        },
        {
          kind: "claim",
          id: null,
          on: { pipelineId: "p-1", attribute: "Owner" },
        },
        {
          kind: "citation",
          id: "c-9",
          on: { sectionId: "s-1", attribute: "Owner" },
        },
        { kind: "link", id: "l-9", on: { sectionId: "s-1" } },
        { kind: "claim", id: "x" }
      )
    ).toEqual([
      "claim | Diameter | Alder to Birch",
      "claim | Owner | North line",
      "source | Source | Owner of Alder to Birch",
      "proposal | Proposal | Alder to Birch",
      "claim | Claim",
    ])
  })

  it("counts what is not loaded here", () => {
    expect(
      asked(section("gone-1"), section("gone-2"), {
        kind: "pipeline",
        id: "gone",
      })
    ).toEqual(["sections | 2 sections", "pipeline | 1 pipeline"])
  })

  it("draws nothing for a question about nothing", () => {
    expect(asked()).toEqual([])
  })
})
