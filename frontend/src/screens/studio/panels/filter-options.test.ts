import { describe, expect, it } from "vitest"

import { editionRows, NO_CRITERIA, ownersBySection } from "@/data/derive"
import { wordsOf } from "@/data/network-words"
import type { Network } from "@/data/schema"
import { requiredFor } from "@/data/status"
import { statesBySection } from "@/data/us-states"
import { evidenceNetwork, testNetwork } from "@/test/network"

import { filterCriteria, type FilterState } from "../filters"
import { useStudio } from "../studio-store"
import { filterOptions, type FilterOptionsFrom } from "./filter-options"

/*
 * What the Filters panel offers, on the invented test network: five sections,
 * two done (Alder to Birch and Dale to Elm, each with a diameter and an
 * in-service year cited), the North line's two owners, Birch to Cedar changed
 * since review with a diameter proposed, and the unnamed section proposed for
 * a pipeline.
 */

const options = (
  network: Network,
  on: Partial<FilterState> = {},
  statesOf: FilterOptionsFrom["statesOf"] = statesBySection(network.sections)
) => {
  const words = wordsOf(network)
  const rule = requiredFor(words)
  const s: FilterState = { ...useStudio.getInitialState(), scope: "all", ...on }
  const owners = ownersBySection(network)
  const editionYears = new Map(network.editions.map((e) => [e.id, e.year]))
  const criteria = {
    ...NO_CRITERIA,
    ...filterCriteria(s),
    owners,
    editionYears,
    statesOf,
    rule,
    words,
  }
  return filterOptions({
    summaries: editionRows(network, rule),
    network,
    owners,
    statesOf,
    editionYears,
    criteria,
    s,
  })
}

/** The network with only these sections. */
const only = (network: Network, ...ids: string[]): Network => ({
  ...network,
  sections: network.sections.filter((s) => ids.includes(s.id)),
})

type Options = ReturnType<typeof filterOptions>

const traced = (network: Network, by: Record<string, string>): Network => ({
  ...network,
  sections: network.sections.map((s) => {
    const id = by[s.id]
    return id ? { ...s, tracedBy: { id, name: `Tracer ${id}` } } : s
  }),
})

describe("the counts", () => {
  it("counts every section, by status and needing a decision", () => {
    const { counts, matching } = options(testNetwork())
    expect(counts).toEqual({
      all: 5,
      status: { "not-started": 3, "in-progress": 0, sufficient: 0, done: 2 },
      needsDecision: 2,
    })
    expect(matching).toBe(5)
  })

  it("matches the sections of the status chosen", () => {
    expect(options(testNetwork(), { status: "done" }).matching).toBe(2)
  })
})

describe("each group's options", () => {
  it("lists editions oldest first, though their ids sort the other way", () => {
    const network = testNetwork()
    // The 1931 edition's id comes after the 1937 one's by name.
    const rename = (id: string) => (id === "ed-1931" ? "z-old" : id)
    const renamed: Network = {
      ...network,
      editions: network.editions.map((e) => ({ ...e, id: rename(e.id) })),
      sections: network.sections.map((s) => ({
        ...s,
        editionIds: s.editionIds.map(rename),
      })),
    }
    expect(options(renamed).editions).toEqual([
      { name: "z-old", count: 2 },
      { name: "ed-1937", count: 3 },
    ])
    const { editionLabel } = options(network)
    expect(editionLabel("ed-1931")).toBe("1931 edition")
    expect(editionLabel("ed-gone")).toBe("ed-gone")
  })

  it("lists who traced, by id, and names them", () => {
    const network = traced(testNetwork(), { "s-1": "a1", "s-3": "b2" })
    const { tracers, tracerName, show } = options(network)
    expect(tracers).toEqual(
      expect.arrayContaining([
        { name: "a1", count: 1 },
        { name: "b2", count: 1 },
      ])
    )
    expect(tracers).toHaveLength(2)
    expect(tracerName("a1")).toBe("Tracer a1")
    expect(tracerName("x9")).toBe("Someone the data no longer names")
    expect(show.tracers).toBe(true)
  })

  it("counts each kind of proposed end, none included", () => {
    expect(options(evidenceNetwork()).ends).toEqual([
      { name: "end", count: 1 },
      { name: "cut", count: 0 },
    ])
  })

  it("spans the shortest to the longest line, in whole km out", () => {
    // About 109.6 km for one degree east at 10 degrees, just under 156 km
    // for the diagonal: the floor of the one, the ceiling of the other.
    expect(options(testNetwork()).lengths).toEqual([109, 156])
    expect(options(only(testNetwork())).lengths).toBeNull()
  })

  it("counts the changed sections, and none when none are", () => {
    expect(options(testNetwork()).changed).toBe(1)
    expect(options(only(testNetwork(), "s-1")).changed).toBe(0)
  })

  it("counts the states each section runs through, and none for the rest", () => {
    const states = new Map([
      ["s-1", ["Georgia"]],
      ["s-3", ["Georgia", "Alabama"]],
    ])
    const found = options(testNetwork(), {}, states).states
    expect(found).toHaveLength(2)
    expect(found).toEqual(
      expect.arrayContaining([
        { name: "Georgia", count: 2 },
        { name: "Alabama", count: 1 },
      ])
    )
  })

  // Each group counts after every filter but its own: choosing one option
  // leaves the others offered, with their counts as before.
  it.each<[string, Partial<FilterState>, (o: Options) => unknown, unknown]>([
    [
      "editions",
      { firstSeenEditions: ["ed-1931"] },
      (o) => o.editions,
      [
        { name: "ed-1931", count: 2 },
        { name: "ed-1937", count: 3 },
      ],
    ],
    [
      "tracers",
      { tracers: ["a1"] },
      (o) => o.tracers.find((t) => t.name === "b2"),
      { name: "b2", count: 1 },
    ],
    [
      "proposed ends",
      { proposedEnd: ["cut"] },
      (o) => o.ends,
      [
        { name: "end", count: 1 },
        { name: "cut", count: 0 },
      ],
    ],
    ["changed", { changedOnly: true }, (o) => o.changed, 1],
    [
      "states",
      { states: ["Alabama"] },
      (o) => o.states.find((x) => x.name === "Georgia"),
      { name: "Georgia", count: 2 },
    ],
    [
      "companies",
      // A company no section has: with it counted, nothing would be left.
      { companies: ["Nobody Gas Co."] },
      (o) => o.companies.find((x) => x.name === "Yew Fuel Co."),
      { name: "Yew Fuel Co.", count: 2 },
    ],
    [
      "diameters",
      { diameters: ["6 in"] },
      (o) => o.diameters.find((x) => x.name === "12 in"),
      { name: "12 in", count: 1 },
    ],
    [
      "unknowns",
      { unknownIn: ["Status"] },
      (o) => o.attributes.find((x) => x.name === "Diameter"),
      { name: "Diameter", count: 3 },
    ],
  ])("%s, with one chosen", (_, on, read, expected) => {
    const network = traced(evidenceNetwork(), { "s-1": "a1", "s-3": "b2" })
    const states = new Map([
      ["s-1", ["Georgia"]],
      ["s-3", ["Georgia", "Alabama"]],
    ])
    // The evidence network adds Fir to Gale (1931, an end proposed, owner
    // Unknown) to the test network.
    const fewer = {
      ...network,
      sections: network.sections.filter((s) => s.id !== "s-6"),
    }
    const subject = on.proposedEnd ? network : fewer
    expect(read(options(subject, on, states))).toEqual(expected)
  })

  it("counts owners, diameters cited, and Unknowns in the attributes' order", () => {
    const { companies, diameters, attributes, span, added } =
      options(testNetwork())
    expect(companies).toEqual(
      expect.arrayContaining([
        { name: "Alder Gas Co.", count: 2 },
        { name: "Yew Fuel Co.", count: 2 },
      ])
    )
    expect(diameters).toEqual(
      expect.arrayContaining([
        { name: "6 in", count: 1 },
        { name: "12 in", count: 1 },
      ])
    )
    expect(attributes).toEqual([
      { name: "Owner", count: 3 },
      { name: "Operator", count: 5 },
      { name: "Diameter", count: 3 },
      { name: "Status", count: 1 },
      { name: "Build date", count: 3 },
    ])
    expect(span).toEqual([1930, 1934])
    expect(added).toEqual(["2026-10-05", "2026-10-05"])
  })
})

describe("which groups show", () => {
  it("shows each group that can narrow the test network", () => {
    expect(options(testNetwork()).show).toEqual({
      editions: true,
      tracers: false,
      states: false,
      length: true,
      ends: false,
      companies: true,
      diameters: true,
      built: true,
      added: true,
      unknownIn: true,
      needsDecision: true,
      changed: true,
    })
    expect(options(evidenceNetwork()).show.ends).toBe(true)
  })

  it("hides each group that cannot narrow a single section", () => {
    // Alder to Birch alone: one of everything, nothing to choose between.
    expect(options(only(testNetwork(), "s-1")).show).toEqual({
      editions: false,
      tracers: false,
      states: false,
      length: true, // 109.6 km reads as 109 to 110
      ends: false,
      companies: false,
      diameters: false,
      built: false,
      added: false,
      unknownIn: false,
      needsDecision: false,
      changed: false,
    })
  })

  it("hides length when every line is the same whole km", () => {
    const flat = only(testNetwork(), "s-1")
    const still: Network = {
      ...flat,
      sections: flat.sections.map((s) => ({
        ...s,
        geometry: {
          type: "LineString",
          coordinates: [
            [0, 0],
            [0, 0],
          ],
        },
      })),
    }
    expect(options(still).lengths).toEqual([0, 0])
    expect(options(still).show.length).toBe(false)
  })

  it("hides Needs your decision when every section, or none, needs one", () => {
    expect(options(only(testNetwork(), "s-2", "s-4")).show.needsDecision).toBe(
      false
    )
    expect(options(only(testNetwork(), "s-1", "s-3")).show.needsDecision).toBe(
      false
    )
  })

  it("shows States when some sections run through one and some do not", () => {
    const states = new Map([["s-1", ["Georgia"]]])
    expect(options(testNetwork(), {}, states).show.states).toBe(true)
  })

  it("hides States when every section runs through the same ones", () => {
    const network = testNetwork()
    const everywhere = new Map(network.sections.map((s) => [s.id, ["Georgia"]]))
    expect(options(network, {}, everywhere).show.states).toBe(false)
  })

  it("hides Changed when every section is changed", () => {
    expect(options(only(testNetwork(), "s-2")).show.changed).toBe(false)
  })

  it("hides Added when no section says when it was added", () => {
    const none = only(testNetwork(), "s-1", "s-3")
    expect(options(none).added).toBeNull()
    expect(options(none).show.added).toBe(false)
  })

  it("hides Built when no section has a build date", () => {
    const none = only(testNetwork(), "s-4", "s-5")
    expect(options(none).span).toBeNull()
    expect(options(none).show.built).toBe(false)
  })

  it("shows a group that is on, though it could narrow nothing", () => {
    const one = only(testNetwork(), "s-1")
    const on = options(one, {
      firstSeenEditions: ["ed-1931"],
      tracers: ["a1"],
      states: ["Georgia"],
      proposedEnd: ["end"],
      companies: ["Alder Gas Co."],
      diameters: ["12 in"],
      unknownIn: ["Owner"],
      needsDecisionOnly: true,
      changedOnly: true,
    }).show
    expect(on).toMatchObject({
      editions: true,
      tracers: true,
      states: true,
      ends: true,
      companies: true,
      diameters: true,
      unknownIn: true,
      needsDecision: true,
      changed: true,
    })
    for (const range of [
      { lengthFrom: 1 },
      { lengthTo: 1 },
      { builtFrom: 1 },
      { builtTo: 1 },
      { addedFrom: "2026-01-01" },
      { addedTo: "2026-01-01" },
    ] satisfies Partial<FilterState>[]) {
      const show = options(only(testNetwork()), range).show
      expect(
        show.length || show.built || show.added,
        JSON.stringify(range)
      ).toBe(true)
      expect(
        [show.length, show.built, show.added].filter(Boolean),
        JSON.stringify(range)
      ).toHaveLength(1)
    }
  })

  it("offers no group about a section on its own on Pipelines", () => {
    const network = traced(evidenceNetwork(), { "s-1": "a1", "s-3": "b2" })
    const states = new Map([["s-1", ["Georgia"]]])
    const { show } = options(
      network,
      {
        scope: "pipelines",
        firstSeenEditions: ["ed-1931"],
        tracers: ["a1"],
        states: ["Georgia"],
        lengthFrom: 1,
        proposedEnd: ["end"],
      },
      states
    )
    expect(show).toMatchObject({
      editions: false,
      tracers: false,
      states: false,
      length: false,
      ends: false,
      companies: true,
    })
  })
})
